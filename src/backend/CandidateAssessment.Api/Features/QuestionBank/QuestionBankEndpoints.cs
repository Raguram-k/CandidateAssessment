using CandidateAssessment.Api.Common;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Api.Features.QuestionBank;

public record QuestionSetDto(long Id, string SectionCode, string SectionName, string? LanguageCode, string? LanguageName, string SetCode,
    SetStatus Status, int QuestionCount, int TimesAssigned);
public record CreateSet(string? SectionCode, string? LanguageCode, string? SetCode);
public record UpdateSet(SetStatus Status);
public record OptionInput(string? Label, string? Text, bool IsCorrect);
public record QuestionInput(long SetId, int QuestionNo, string? Text, IReadOnlyList<OptionInput>? Options);
public record OptionView(string Label, string Text, bool IsCorrect);
public record QuestionDto(long Id, long SetId, int QuestionNo, int VersionNo, string Text, IReadOnlyList<OptionView> Options, bool Answered);

/// <summary>FR-28 to FR-33: sets, questions and versions. Excel import lives in <see cref="QuestionImport"/>.</summary>
public static class QuestionBankEndpoints
{
    public static readonly string[] Labels = ["A", "B", "C", "D"];

    public static void MapQuestionBank(this RouteGroupBuilder staff)
    {
        var g = staff.MapGroup("").RequireAuthorization(Common.Auth.AuthorPolicy);
        g.MapGet("/question-sets", ListSetsAsync);
        g.MapPost("/question-sets", CreateSetAsync);
        g.MapPut("/question-sets/{id:long}", UpdateSetAsync);
        g.MapGet("/questions", ListQuestionsAsync);
        g.MapPost("/questions", (QuestionInput body, AppDbContext db, IAuditTrail audit, CancellationToken ct) => SaveQuestionAsync(null, body, db, audit, ct));
        g.MapPut("/questions/{id:long}", (long id, QuestionInput body, AppDbContext db, IAuditTrail audit, CancellationToken ct) => SaveQuestionAsync(id, body, db, audit, ct));
        g.MapPost("/question-imports", QuestionImport.ImportAsync).DisableAntiforgery();
        g.MapGet("/question-imports/template", QuestionImport.Template);
    }

    private static async Task<List<QuestionSetDto>> ListSetsAsync(AppDbContext db, CancellationToken ct) =>
        await db.QuestionSets.AsNoTracking()
            .OrderBy(s => s.SectionId).ThenBy(s => s.LanguageId).ThenBy(s => s.SetCode)
            .Select(s => new QuestionSetDto(s.Id, s.Section!.Code, s.Section.Name, s.Language == null ? null : s.Language.Code,
                s.Language == null ? null : s.Language.Name, s.SetCode, s.Status,
                s.Questions.Count(q => q.CurrentVersionId != null),
                db.AttemptSections.Count(a => a.QuestionSetId == s.Id)))
            .ToListAsync(ct);

    private static async Task<QuestionSetDto> CreateSetAsync(CreateSet body, AppDbContext db, IAuditTrail audit, CancellationToken ct)
    {
        var section = await db.Sections.FirstOrDefaultAsync(s => s.Code == (body.SectionCode ?? "").ToUpper(), ct)
            ?? throw ApiException.BadRequest("Choose a section.");
        Language? language = null;
        if (section.RequiresLanguage)
        {
            language = await db.Languages.FirstOrDefaultAsync(l => l.Code == (body.LanguageCode ?? "").ToUpper(), ct)
                ?? throw ApiException.BadRequest($"{section.Name} sets need a language.");
        }
        var languageId = language?.Id;
        var code = (body.SetCode ?? "").Trim().ToUpperInvariant();
        if (code.Length == 0)
        {
            // The app names the set: next free number for this section/language, e.g. JS2.
            var prefix = SetCodes.Prefix(section.Code, language?.Code);
            var used = await db.QuestionSets.Where(s => s.SectionId == section.Id && s.LanguageId == languageId).Select(s => s.SetCode).ToListAsync(ct);
            code = SetCodes.For(section.Code, language?.Code, SetCodes.NextNumber(prefix, used));
        }
        if (code.Length > 20) throw ApiException.BadRequest("Set codes are up to 20 characters.");
        // Checked here as well as by the unique index, which SQL Server filters to rows with a language.
        if (await db.QuestionSets.AnyAsync(s => s.SectionId == section.Id && s.LanguageId == languageId && s.SetCode == code, ct))
            throw ApiException.Conflict("A set with this code already exists for this section and language.");

        var set = new QuestionSet { SectionId = section.Id, LanguageId = language?.Id, SetCode = code };
        db.QuestionSets.Add(set);
        await db.SaveChangesAsync(ct);
        audit.Record("CreateSet", "QuestionSet", set.Id, null, new { Section = section.Code, Language = language?.Code, set.SetCode });
        await db.SaveChangesAsync(ct);
        return new QuestionSetDto(set.Id, section.Code, section.Name, language?.Code, language?.Name, code, set.Status, 0, 0);
    }

    /// <summary>FR-31: retired sets are never assigned but stay attached to past attempts.</summary>
    private static async Task<IResult> UpdateSetAsync(long id, UpdateSet body, AppDbContext db, IAuditTrail audit, CancellationToken ct)
    {
        var set = await db.QuestionSets.FirstOrDefaultAsync(s => s.Id == id, ct) ?? throw ApiException.NotFound("Set not found.");
        if (!Enum.IsDefined(body.Status)) throw ApiException.BadRequest("Unknown status.");
        if (set.Status == body.Status) return Results.NoContent();
        audit.Record(body.Status == SetStatus.Retired ? "RetireSet" : "ActivateSet", "QuestionSet", set.Id, new { set.Status }, new { body.Status });
        set.Status = body.Status;
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    private static async Task<List<QuestionDto>> ListQuestionsAsync([FromQuery] long setId, AppDbContext db, CancellationToken ct)
    {
        var rows = await db.Questions.AsNoTracking()
            .Where(q => q.QuestionSetId == setId && q.CurrentVersionId != null)
            .OrderBy(q => q.QuestionNo)
            .Select(q => new
            {
                q.Id, q.QuestionNo,
                Version = q.Versions.First(v => v.Id == q.CurrentVersionId),
                Answered = db.AttemptQuestions.Any(a => a.QuestionVersionId == q.CurrentVersionId),
            })
            .ToListAsync(ct);
        var versionIds = rows.Select(r => r.Version.Id).ToList();
        var options = await db.QuestionOptions.AsNoTracking().Where(o => versionIds.Contains(o.QuestionVersionId)).ToListAsync(ct);
        return rows.Select(r => new QuestionDto(r.Id, setId, r.QuestionNo, r.Version.VersionNo, r.Version.Text,
            options.Where(o => o.QuestionVersionId == r.Version.Id).OrderBy(o => o.Label).Select(o => new OptionView(o.Label, o.Text, o.IsCorrect)).ToList(),
            r.Answered)).ToList();
    }

    /// <summary>FR-30 rules that apply to a single question, used by the editor and the import.</summary>
    public static IEnumerable<string> Problems(string text, IReadOnlyList<(string Text, bool IsCorrect)> options)
    {
        if (string.IsNullOrWhiteSpace(text)) yield return "Enter the question text.";
        if (options.Count != 4 || options.Any(o => string.IsNullOrWhiteSpace(o.Text))) yield return "Fill in all four options.";
        if (options.Any(o => o.Text.Length > 2000)) yield return "Keep each option under 2,000 characters.";
        if (options.Count(o => o.IsCorrect) != 1) yield return "Mark exactly one option as correct.";
        var texts = options.Select(o => o.Text.Trim().ToLowerInvariant()).Where(t => t.Length > 0).ToList();
        if (texts.Distinct().Count() != texts.Count) yield return "Options must all be different.";
    }

    /// <summary>
    /// FR-28, FR-32: create or edit a question. A question that candidates have seen gets a new version, so past
    /// answers keep pointing at the version that was shown. Otherwise the current version is edited in place.
    /// </summary>
    private static async Task<QuestionDto> SaveQuestionAsync(long? id, QuestionInput body, AppDbContext db, IAuditTrail audit, CancellationToken ct)
    {
        var text = body.Text?.Trim() ?? "";
        var input = (body.Options ?? []).Select(o => (Text: o.Text?.Trim() ?? "", o.IsCorrect)).ToList();
        var problem = Problems(text, input).FirstOrDefault();
        if (problem is not null) throw ApiException.BadRequest(problem);
        if (body.QuestionNo < 1) throw ApiException.BadRequest("Question number must be 1 or more.");

        var set = await db.QuestionSets.FirstOrDefaultAsync(s => s.Id == body.SetId, ct) ?? throw ApiException.NotFound("Set not found.");
        if (set.Status == SetStatus.Retired) throw ApiException.Conflict("This set is retired. Re-activate it to change its questions.");
        if (await db.Questions.AnyAsync(q => q.QuestionSetId == set.Id && q.QuestionNo == body.QuestionNo && q.Id != id, ct))
            throw ApiException.Conflict($"Question number {body.QuestionNo} is already used in this set.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        Question question;
        QuestionVersion version;
        if (id is null)
        {
            question = new Question { QuestionSetId = set.Id, QuestionNo = body.QuestionNo };
            version = NewVersion(1, text, input);
            question.Versions.Add(version);
            db.Questions.Add(question);
            await db.SaveChangesAsync(ct);
            question.CurrentVersionId = version.Id;
            audit.Record("CreateQuestion", "Question", question.Id, null, Snapshot(question.QuestionNo, version));
        }
        else
        {
            question = await db.Questions.FirstOrDefaultAsync(q => q.Id == id && q.QuestionSetId == set.Id, ct)
                ?? throw ApiException.NotFound("Question not found.");
            var current = await db.QuestionVersions.Include(v => v.Options).FirstAsync(v => v.Id == question.CurrentVersionId, ct);
            var before = Snapshot(question.QuestionNo, current);
            var seen = await db.AttemptQuestions.AnyAsync(a => a.QuestionVersionId == current.Id, ct);
            question.QuestionNo = body.QuestionNo;
            if (seen)
            {
                var maxNo = await db.QuestionVersions.Where(v => v.QuestionId == question.Id).MaxAsync(v => v.VersionNo, ct);
                version = NewVersion(maxNo + 1, text, input);
                version.QuestionId = question.Id;
                db.QuestionVersions.Add(version);
                await db.SaveChangesAsync(ct);
                question.CurrentVersionId = version.Id;
            }
            else
            {
                version = current;
                version.Text = text;
                var ordered = version.Options.OrderBy(o => o.Label).ToList();
                // Clear the correct flag first: the filtered unique index allows only one correct option at any moment.
                foreach (var o in ordered) o.IsCorrect = false;
                await db.SaveChangesAsync(ct);
                for (var i = 0; i < 4; i++) { ordered[i].Text = input[i].Text; ordered[i].IsCorrect = input[i].IsCorrect; }
            }
            audit.Record("EditQuestion", "Question", question.Id, before, Snapshot(question.QuestionNo, version));
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return new QuestionDto(question.Id, set.Id, question.QuestionNo, version.VersionNo, version.Text,
            version.Options.OrderBy(o => o.Label).Select(o => new OptionView(o.Label, o.Text, o.IsCorrect)).ToList(), false);
    }

    public static QuestionVersion NewVersion(int versionNo, string text, IReadOnlyList<(string Text, bool IsCorrect)> options) => new()
    {
        VersionNo = versionNo,
        Text = text,
        Options = options.Select((o, i) => new QuestionOption { Label = Labels[i], Text = o.Text, IsCorrect = o.IsCorrect }).ToList(),
    };

    private static object Snapshot(int questionNo, QuestionVersion v) => new
    {
        QuestionNo = questionNo, v.VersionNo, v.Text,
        Options = v.Options.OrderBy(o => o.Label).Select(o => new { o.Label, o.Text, o.IsCorrect }),
    };
}
