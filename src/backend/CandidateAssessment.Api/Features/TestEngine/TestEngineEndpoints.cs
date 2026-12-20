using System.Security.Cryptography;
using CandidateAssessment.Api.Common;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Domain.Rules;
using CandidateAssessment.Infrastructure.Attempts;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Api.Features.TestEngine;

public record LanguageDto(string Code, string Name);
/// <param name="Available">False when no active set with enough questions exists, so the section can't be started yet.</param>
public record CandidateSectionDto(string Code, string Name, string State, long? AttemptSectionId, string? LanguageName, bool Available);
public record SectionReadinessDto(string Code, string Name, bool Ready, IReadOnlyList<string> Languages);
public record ReadinessDto(int MinQuestionsPerSet, bool AllReady, IReadOnlyList<SectionReadinessDto> Sections);
public record CandidateAttemptDto(string CandidateName, bool InstructionsAccepted, int TimeLimitMinutes, int QuestionsPerSection,
    bool AllowSkipping, IReadOnlyList<CandidateSectionDto> Sections, IReadOnlyList<LanguageDto> Languages);
public record StartSection(string? Section, string? Language);
public record StartedSection(long AttemptSectionId);
public record OptionDto(long Id, string Text);
public record QuestionDto(long AttemptQuestionId, int Position, string Text, IReadOnlyList<OptionDto> Options);
public record CurrentQuestionDto(bool SectionDone, string SectionName, string? LanguageName, int SecondsLeft, int Total, int Answered,
    bool AllowSkipping, QuestionDto? Question);
public record SaveResponse(long AttemptQuestionId, long? OptionId);

/// <summary>
/// FR-6 to FR-17. The server holds the candidate's place: set assignment, the stored shuffle, the deadline and
/// the next question all come from the database, never from the browser. The correct option is never sent.
/// </summary>
public static class TestEngineEndpoints
{
    public static void MapTestEngine(this RouteGroupBuilder candidate)
    {
        var g = candidate.MapGroup("").RequireAuthorization(Common.Auth.CandidatePolicy);
        g.MapGet("/attempt", GetAttemptAsync);
        g.MapPost("/attempt/instructions", AcceptInstructionsAsync);
        g.MapPost("/sections", StartSectionAsync);
        g.MapGet("/sections/{id:long}/current", CurrentAsync);
        g.MapPost("/sections/{id:long}/responses", SaveResponseAsync);
        g.MapPost("/sections/{id:long}/finish", FinishAsync);
    }

    /// <summary>The signed-in candidate's attempt, if it can still be taken.</summary>
    /// <param name="readOnly">Reads are still allowed once the attempt is Completed, so the candidate sees the closing screens.</param>
    internal static async Task<Attempt> OwnAttemptAsync(HttpContext http, AppDbContext db, CancellationToken ct, bool readOnly = false)
    {
        var id = http.RequireAttemptId();
        var attempt = await db.Attempts.FirstOrDefaultAsync(a => a.Id == id, ct)
            ?? throw ApiException.Unauthorized("Your session has ended. Please sign in again.");
        var allowed = AttemptStatusRules.AllowsCandidateSignIn(attempt.Status) || (readOnly && attempt.Status == AttemptStatus.Completed);
        if (!allowed) throw ApiException.Forbidden("This test is no longer available. Please contact the recruitment team.");
        return attempt;
    }

    internal static async Task<AttemptSection> OwnSectionAsync(long sectionId, Attempt attempt, AppDbContext db, CancellationToken ct) =>
        await db.AttemptSections.Include(s => s.Section).FirstOrDefaultAsync(s => s.Id == sectionId && s.AttemptId == attempt.Id, ct)
        ?? throw ApiException.NotFound("Section not found.");

    /// <summary>Sets that can be assigned: active, and holding at least the minimum number of questions (FR-33).</summary>
    internal static IQueryable<QuestionSet> AssignableSets(AppDbContext db, int minQuestions) =>
        db.QuestionSets.Where(s => s.Status == SetStatus.Active
                                   && s.Questions.Count(q => q.CurrentVersionId != null) >= minQuestions);

    internal static async Task<CandidateAttemptDto> GetAttemptAsync(HttpContext http, AppDbContext db, AttemptLifecycle lifecycle,
        IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var o = options.Value;
        var attempt = await OwnAttemptAsync(http, db, ct, readOnly: true);
        await CloseOverdueAsync(attempt, db, lifecycle, clock, ct);

        var name = await db.Candidates.Where(c => c.Id == attempt.CandidateId).Select(c => c.Name).FirstAsync(ct);
        var sections = await db.Sections.AsNoTracking().OrderBy(s => s.Id).ToListAsync(ct);
        var mine = await db.AttemptSections.AsNoTracking().Where(s => s.AttemptId == attempt.Id).ToListAsync(ct);
        var languages = await db.Languages.AsNoTracking().OrderBy(l => l.Id).ToListAsync(ct);
        var ready = await ReadinessAsync(db, o.MinQuestionsPerSet, ct);
        var assignableLanguageIds = ready.TechLanguageIds;

        return new CandidateAttemptDto(
            name,
            attempt.InstructionsAcceptedAt is not null,
            o.SectionTimeLimitMinutes,
            o.MinQuestionsPerSet,
            o.AllowSkipping,
            sections.Select(s =>
            {
                var a = mine.FirstOrDefault(x => x.SectionId == s.Id);
                var state = a is null ? "NotStarted" : a.Status == AttemptSectionStatus.Closed ? "Completed" : "InProgress";
                return new CandidateSectionDto(s.Code, s.Name, state, a?.Id, languages.FirstOrDefault(l => l.Id == a?.LanguageId)?.Name,
                    ready.SectionIds.Contains(s.Id));
            }).ToList(),
            languages.Where(l => assignableLanguageIds.Contains(l.Id)).Select(l => new LanguageDto(l.Code, l.Name)).ToList());
    }

    /// <summary>
    /// Which sections can be started right now: those with an active set holding enough questions. Technical also
    /// needs a language, so it is ready only when at least one language has such a set.
    /// </summary>
    internal static async Task<(HashSet<long> SectionIds, List<long> TechLanguageIds)> ReadinessAsync(AppDbContext db, int minQuestions,
        CancellationToken ct)
    {
        var techIds = await db.Sections.Where(s => s.RequiresLanguage).Select(s => s.Id).ToListAsync(ct);
        var sets = await AssignableSets(db, minQuestions).Select(s => new { s.SectionId, s.LanguageId }).Distinct().ToListAsync(ct);
        var ready = sets.Where(s => !techIds.Contains(s.SectionId) || s.LanguageId != null).Select(s => s.SectionId).ToHashSet();
        var techLanguages = sets.Where(s => techIds.Contains(s.SectionId) && s.LanguageId != null).Select(s => s.LanguageId!.Value).Distinct().ToList();
        return (ready, techLanguages);
    }

    /// <summary>Staff: whether candidates can take every section, so an empty question bank is spotted before anyone is invited.</summary>
    internal static async Task<ReadinessDto> StaffReadinessAsync(AppDbContext db, IOptions<AssessmentOptions> options, CancellationToken ct)
    {
        var min = options.Value.MinQuestionsPerSet;
        var (ready, techLanguageIds) = await ReadinessAsync(db, min, ct);
        var sections = await db.Sections.AsNoTracking().OrderBy(s => s.Id).ToListAsync(ct);
        var languages = await db.Languages.AsNoTracking().Where(l => techLanguageIds.Contains(l.Id)).OrderBy(l => l.Id).Select(l => l.Name).ToListAsync(ct);
        var dto = sections.Select(s => new SectionReadinessDto(s.Code, s.Name, ready.Contains(s.Id), s.RequiresLanguage ? languages : [])).ToList();
        return new ReadinessDto(min, dto.All(s => s.Ready), dto);
    }

    private static async Task<IResult> AcceptInstructionsAsync(HttpContext http, AppDbContext db, TimeProvider clock, CancellationToken ct)
    {
        var attempt = await OwnAttemptAsync(http, db, ct);
        attempt.InstructionsAcceptedAt ??= clock.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    /// <summary>FR-7 to FR-10: start a section; the server picks the set at random and stores the shuffle once.</summary>
    private static async Task<StartedSection> StartSectionAsync(StartSection body, HttpContext http, AppDbContext db,
        AttemptLifecycle lifecycle, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var o = options.Value;
        var now = clock.GetUtcNow().UtcDateTime;
        var attempt = await OwnAttemptAsync(http, db, ct);
        if (attempt.InstructionsAcceptedAt is null) throw ApiException.Conflict("Please accept the instructions first.");
        await CloseOverdueAsync(attempt, db, lifecycle, clock, ct);

        var section = await db.Sections.FirstOrDefaultAsync(s => s.Code == (body.Section ?? "").ToUpper(), ct)
            ?? throw ApiException.BadRequest("Unknown section.");
        var mine = await db.AttemptSections.Where(s => s.AttemptId == attempt.Id).ToListAsync(ct);
        var existing = mine.FirstOrDefault(s => s.SectionId == section.Id);
        if (existing is not null)
        {
            if (existing.Status == AttemptSectionStatus.Closed) throw ApiException.Conflict("This section has already been completed.");
            return new StartedSection(existing.Id);
        }
        if (mine.Any(s => s.Status == AttemptSectionStatus.InProgress)) throw ApiException.Conflict("Finish the open section first.");

        long? languageId = null;
        if (section.RequiresLanguage)
        {
            languageId = await db.Languages.Where(l => l.Code == (body.Language ?? "").ToUpper()).Select(l => (long?)l.Id).FirstOrDefaultAsync(ct)
                ?? throw ApiException.BadRequest("Choose a programming language.");
        }

        var setIds = await AssignableSets(db, o.MinQuestionsPerSet)
            .Where(s => s.SectionId == section.Id && s.LanguageId == languageId).Select(s => s.Id).ToListAsync(ct);
        if (setIds.Count == 0) throw ApiException.Conflict("No question set is available for this section yet. Please contact the recruitment team.");
        var setId = setIds[RandomNumberGenerator.GetInt32(setIds.Count)];

        var versionIds = await db.Questions.Where(q => q.QuestionSetId == setId && q.CurrentVersionId != null)
            .Select(q => q.CurrentVersionId!.Value).ToListAsync(ct);
        var optionIds = await db.QuestionOptions.Where(op => versionIds.Contains(op.QuestionVersionId))
            .Select(op => new { op.QuestionVersionId, op.Id }).ToListAsync(ct);

        var started = new AttemptSection
        {
            AttemptId = attempt.Id,
            SectionId = section.Id,
            LanguageId = languageId,
            QuestionSetId = setId,
            StartedAt = now,
            DeadlineAt = now.AddMinutes(o.SectionTimeLimitMinutes),
            MaxScore = versionIds.Count,
            CreatedAt = now,
            Questions = Shuffle(versionIds).Select((v, i) => new AttemptQuestion
            {
                QuestionVersionId = v,
                Position = i + 1,
                OptionOrder = string.Join(',', Shuffle(optionIds.Where(x => x.QuestionVersionId == v).Select(x => x.Id).ToList())),
                CreatedAt = now,
            }).ToList(),
        };
        db.AttemptSections.Add(started);
        if (attempt.Status == AttemptStatus.Invited)
            lifecycle.ChangeStatus(attempt, AttemptStatus.InProgress, "Candidate started the test", null);

        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException)
        {
            // A double click started the same section twice; the unique index kept the first one.
            db.ChangeTracker.Clear();
            var first = await db.AttemptSections.FirstAsync(s => s.AttemptId == attempt.Id && s.SectionId == section.Id, ct);
            return new StartedSection(first.Id);
        }
        return new StartedSection(started.Id);
    }

    /// <summary>FR-10 to FR-14: the next unanswered question in the stored order, with the time left.</summary>
    private static async Task<CurrentQuestionDto> CurrentAsync(long id, HttpContext http, AppDbContext db, AttemptLifecycle lifecycle,
        IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var attempt = await OwnAttemptAsync(http, db, ct, readOnly: true);
        var section = await OwnSectionAsync(id, attempt, db, ct);

        var questions = await db.AttemptQuestions.AsNoTracking()
            .Where(q => q.AttemptSectionId == section.Id)
            .Select(q => new { q.Id, q.Position, q.QuestionVersionId, q.OptionOrder, Answered = q.Response != null })
            .OrderBy(q => q.Position).ToListAsync(ct);
        var next = questions.FirstOrDefault(q => !q.Answered);

        if (section.Status == AttemptSectionStatus.InProgress && (now >= section.DeadlineAt || next is null))
        {
            await lifecycle.CloseSectionAsync(section, next is null ? SectionCloseReason.Finished : SectionCloseReason.TimeUp, ct);
            await lifecycle.CompleteIfDoneAsync(attempt, ct);
            await db.SaveChangesAsync(ct);
        }

        var languageName = section.LanguageId is null ? null
            : await db.Languages.Where(l => l.Id == section.LanguageId).Select(l => l.Name).FirstAsync(ct);
        var done = section.Status == AttemptSectionStatus.Closed;
        QuestionDto? question = null;
        if (!done && next is not null)
        {
            var version = await db.QuestionVersions.AsNoTracking().Include(v => v.Options).FirstAsync(v => v.Id == next.QuestionVersionId, ct);
            var order = next.OptionOrder.Split(',').Select(long.Parse).ToList();
            question = new QuestionDto(next.Id, next.Position, version.Text,
                order.Select(oid => version.Options.First(op => op.Id == oid)).Select(op => new OptionDto(op.Id, op.Text)).ToList());
        }

        return new CurrentQuestionDto(
            done,
            section.Section!.Name,
            languageName,
            done ? 0 : Math.Max(0, (int)Math.Floor((section.DeadlineAt - now).TotalSeconds)),
            questions.Count,
            questions.Count(q => q.Answered),
            options.Value.AllowSkipping,
            question);
    }

    /// <summary>FR-13: each answer is saved on its own the moment it arrives. Saving it twice has no extra effect.</summary>
    private static async Task<IResult> SaveResponseAsync(long id, SaveResponse body, HttpContext http, AppDbContext db,
        AttemptLifecycle lifecycle, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var o = options.Value;
        var now = clock.GetUtcNow().UtcDateTime;
        var attempt = await OwnAttemptAsync(http, db, ct);
        var section = await OwnSectionAsync(id, attempt, db, ct);

        if (section.Status == AttemptSectionStatus.Closed || now > section.DeadlineAt.AddSeconds(o.DeadlineGraceSeconds))
            throw ApiException.Conflict("Time is up for this section. Your saved answers have been kept.");

        var aq = await db.AttemptQuestions.Include(q => q.Response)
            .FirstOrDefaultAsync(q => q.Id == body.AttemptQuestionId && q.AttemptSectionId == section.Id, ct)
            ?? throw ApiException.NotFound("Question not found.");
        if (aq.Response is not null) return Results.NoContent();

        // FR-11: answers come in order; no going back and no jumping ahead.
        var firstOpen = await db.AttemptQuestions.Where(q => q.AttemptSectionId == section.Id && q.Response == null)
            .OrderBy(q => q.Position).Select(q => q.Id).FirstAsync(ct);
        if (firstOpen != aq.Id) throw ApiException.Conflict("Please answer the questions in order.");

        if (body.OptionId is null)
        {
            if (!o.AllowSkipping) throw ApiException.BadRequest("Choose an answer to continue.");
        }
        else if (!aq.OptionOrder.Split(',').Contains(body.OptionId.Value.ToString()))
        {
            throw ApiException.BadRequest("That option does not belong to this question.");
        }

        db.Responses.Add(new Response { AttemptQuestionId = aq.Id, QuestionOptionId = body.OptionId, AnsweredAt = now, CreatedAt = now });
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Results.NoContent(); } // a retry raced the first save

        if (!await db.AttemptQuestions.AnyAsync(q => q.AttemptSectionId == section.Id && q.Response == null, ct))
        {
            await lifecycle.CloseSectionAsync(section, SectionCloseReason.Finished, ct);
            await lifecycle.CompleteIfDoneAsync(attempt, ct);
            await db.SaveChangesAsync(ct);
        }
        return Results.NoContent();
    }

    private static async Task<IResult> FinishAsync(long id, HttpContext http, AppDbContext db, AttemptLifecycle lifecycle, CancellationToken ct)
    {
        var attempt = await OwnAttemptAsync(http, db, ct);
        var section = await OwnSectionAsync(id, attempt, db, ct);
        await lifecycle.CloseSectionAsync(section, SectionCloseReason.Finished, ct);
        await lifecycle.CompleteIfDoneAsync(attempt, ct);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    /// <summary>Closes this attempt's sections that ran out of time, in case the deadline job hasn't yet.</summary>
    private static async Task CloseOverdueAsync(Attempt attempt, AppDbContext db, AttemptLifecycle lifecycle, TimeProvider clock, CancellationToken ct)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var overdue = await db.AttemptSections
            .Where(s => s.AttemptId == attempt.Id && s.Status == AttemptSectionStatus.InProgress && s.DeadlineAt <= now).ToListAsync(ct);
        if (overdue.Count == 0) return;
        foreach (var s in overdue) await lifecycle.CloseSectionAsync(s, SectionCloseReason.TimeUp, ct);
        await lifecycle.CompleteIfDoneAsync(attempt, ct);
        await db.SaveChangesAsync(ct);
    }

    private static List<T> Shuffle<T>(List<T> items)
    {
        var a = items.ToList();
        for (var i = a.Count - 1; i > 0; i--)
        {
            var j = RandomNumberGenerator.GetInt32(i + 1);
            (a[i], a[j]) = (a[j], a[i]);
        }
        return a;
    }
}
