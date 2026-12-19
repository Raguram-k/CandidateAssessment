using CandidateAssessment.Api.Common;
using CandidateAssessment.Api.Features.Candidates;
using CandidateAssessment.Api.Features.Proctoring;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Domain.Rules;
using CandidateAssessment.Infrastructure.Attempts;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Security;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Api.Features.Attempts;

public record CandidateInfo(long Id, string Name, string Phone, string? Email);
public record OtherAttempt(long AttemptId, int AttemptNo, AttemptStatus Status, DateTime CreatedAt);
public record AnswerOption(long Id, string Label, string Text, bool IsCorrect);
public record AnswerReview(int Position, string Text, int VersionNo, IReadOnlyList<AnswerOption> Options, long? ChosenOptionId, DateTime? AnsweredAt);
public record SectionResult(long AttemptSectionId, string Code, string Name, string? LanguageName, string SetCode, AttemptSectionStatus Status,
    DateTime StartedAt, DateTime DeadlineAt, DateTime? FinishedAt, SectionCloseReason? CloseReason, int? Score, int MaxScore, bool Flagged,
    IReadOnlyDictionary<ProctorEventType, int> ProctorCounts, IReadOnlyList<ProctoringEventView> Events, IReadOnlyList<AnswerReview> Answers);
public record ProctoringEventView(ProctorEventType Type, DateTime OccurredAt, string? Detail);
public record FeedbackDto(int Round, string InterviewerName, string Comment, int? Rating, FeedbackOutcome? Outcome, DateTime UpdatedAt, bool CanEdit);
public record StatusChangeDto(AttemptStatus? From, AttemptStatus To, string? Reason, string ChangedBy, DateTime ChangedAt);
public record AttemptDetailDto(long AttemptId, int AttemptNo, AttemptStatus Status, DateTime CodeExpiresAt, int ResumeCount, DateTime CreatedAt,
    CandidateInfo Candidate, IReadOnlyList<OtherAttempt> OtherAttempts, IReadOnlyList<SectionResult> Sections,
    IReadOnlyList<FeedbackDto> Feedback, IReadOnlyList<StatusChangeDto> StatusChanges);
public record ChangeStatus(AttemptStatus To, string? Reason, string? Password);
public record Repermit(string? Reason, string? Password);

/// <summary>FR-22 to FR-25: attempt detail, access codes, block/unlock/malpractice and re-permit.</summary>
public static class AttemptsEndpoints
{
    public static void MapAttempts(this RouteGroupBuilder staff)
    {
        staff.MapGet("/attempts/{id:long}", DetailAsync).RequireAuthorization(Common.Auth.AdminOrInterviewerPolicy);
        staff.MapPost("/attempts/{id:long}/access-code", RegenerateCodeAsync).RequireAuthorization(Common.Auth.AdminPolicy);
        staff.MapPost("/attempts/{id:long}/status", ChangeStatusAsync).RequireAuthorization(Common.Auth.AdminPolicy);
        staff.MapPost("/candidates/{id:long}/attempts", RepermitAsync).RequireAuthorization(Common.Auth.AdminPolicy);
    }

    internal static async Task<AttemptDetailDto> DetailAsync(long id, HttpContext http, AppDbContext db, IOptions<AssessmentOptions> options,
        TimeProvider clock, CancellationToken ct)
    {
        var me = http.RequireStaffId();
        var now = clock.GetUtcNow().UtcDateTime;
        var o = options.Value;
        var a = await db.Attempts.AsNoTracking().Include(x => x.Candidate).Include(x => x.Feedback)
            .FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw ApiException.NotFound("Attempt not found.");

        var others = await db.Attempts.AsNoTracking().Where(x => x.CandidateId == a.CandidateId && x.Id != a.Id)
            .OrderByDescending(x => x.AttemptNo).Select(x => new OtherAttempt(x.Id, x.AttemptNo, x.Status, x.CreatedAt)).ToListAsync(ct);

        var sections = await db.AttemptSections.AsNoTracking().Include(s => s.Section).Include(s => s.ProctorEvents)
            .Where(s => s.AttemptId == a.Id).OrderBy(s => s.SectionId).ToListAsync(ct);
        var sectionIds = sections.Select(s => s.Id).ToList();
        var questions = await db.AttemptQuestions.AsNoTracking().Include(q => q.Response)
            .Include(q => q.QuestionVersion!).ThenInclude(v => v.Options)
            .Where(q => sectionIds.Contains(q.AttemptSectionId)).OrderBy(q => q.Position).ToListAsync(ct);
        var setIds = sections.Select(s => s.QuestionSetId).ToList();
        var setCodes = await db.QuestionSets.AsNoTracking().Where(s => setIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, s => s.SetCode, ct);
        var languages = await db.Languages.AsNoTracking().ToDictionaryAsync(l => l.Id, l => l.Name, ct);
        var flagged = await ProctoringEndpoints.FlaggedSectionIdsAsync(db, o.TabSwitchFlagThreshold, sectionIds, ct);

        var staffIds = a.Feedback.Select(f => f.InterviewerId).ToList();
        var changes = await db.StatusChanges.AsNoTracking().Where(c => c.AttemptId == a.Id).OrderBy(c => c.CreatedAt).ToListAsync(ct);
        staffIds.AddRange(changes.Where(c => c.ChangedById != null).Select(c => c.ChangedById!.Value));
        staffIds.Add(a.Candidate!.CreatedById);
        var staffNames = await db.StaffUsers.AsNoTracking().Where(u => staffIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.DisplayName, ct);

        var sectionDtos = sections.Select(s => new SectionResult(
            s.Id, s.Section!.Code, s.Section.Name, s.LanguageId is { } l ? languages[l] : null, setCodes[s.QuestionSetId], s.Status,
            s.StartedAt, s.DeadlineAt, s.FinishedAt, s.CloseReason, s.Score, s.MaxScore, flagged.Contains(s.Id),
            s.ProctorEvents.GroupBy(e => e.Type).ToDictionary(g => g.Key, g => g.Count()),
            s.ProctorEvents.OrderBy(e => e.OccurredAt).Select(e => new ProctoringEventView(e.Type, e.OccurredAt, e.Detail)).ToList(),
            questions.Where(q => q.AttemptSectionId == s.Id).Select(q =>
            {
                var order = q.OptionOrder.Split(',').Select(long.Parse).ToList();
                var opts = order.Select((oid, i) =>
                {
                    var op = q.QuestionVersion!.Options.First(x => x.Id == oid);
                    return new AnswerOption(op.Id, ((char)('A' + i)).ToString(), op.Text, op.IsCorrect);
                }).ToList();
                return new AnswerReview(q.Position, q.QuestionVersion!.Text, q.QuestionVersion.VersionNo, opts,
                    q.Response?.QuestionOptionId, q.Response?.AnsweredAt);
            }).ToList())).ToList();

        var window = TimeSpan.FromHours(o.FeedbackEditWindowHours);
        var feedback = a.Feedback.OrderBy(f => f.RoundNo).Select(f => new FeedbackDto(
            f.RoundNo, f.InterviewerName, f.Comment, f.Rating, f.Outcome, f.UpdatedAt ?? f.CreatedAt,
            f.InterviewerId == me && now - f.CreatedAt < window)).ToList();

        // The first entry is the attempt being created; later ones come from status_change.
        var history = new List<StatusChangeDto>
        {
            new(null, AttemptStatus.Invited, a.AttemptNo == 1 ? "Registered" : "Re-permitted",
                a.AttemptNo == 1 ? staffNames.GetValueOrDefault(a.Candidate.CreatedById, "staff") : "admin", a.CreatedAt),
        };
        history.AddRange(changes.Select(c => new StatusChangeDto(c.FromStatus, c.ToStatus, c.Reason,
            c.ChangedById is { } sid ? staffNames.GetValueOrDefault(sid, "staff") : "system", c.CreatedAt)));

        return new AttemptDetailDto(a.Id, a.AttemptNo, a.Status, a.CodeExpiresAt, a.ResumeCount, a.CreatedAt,
            new CandidateInfo(a.Candidate.Id, a.Candidate.Name, a.Candidate.Phone, a.Candidate.Email),
            others, sectionDtos, feedback, history);
    }

    /// <summary>FR-3: a new code replaces the old one at once. An expired attempt is re-opened.</summary>
    private static async Task<IssuedCodeDto> RegenerateCodeAsync(long id, HttpContext http, AppDbContext db, ISecretHasher hasher,
        IAccessCodeGenerator codes, AttemptLifecycle lifecycle, IAuditTrail audit, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var staffId = http.RequireStaffId();
        var a = await db.Attempts.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw ApiException.NotFound("Attempt not found.");
        if (!AttemptStatusRules.AllowsCodeRegeneration(a.Status))
            throw ApiException.Conflict("A code can’t be issued for an attempt that has ended. Re-permit the candidate instead.");

        var code = codes.Generate();
        var before = new { a.Status, a.CodeExpiresAt };
        if (a.Status == AttemptStatus.Expired) lifecycle.ChangeStatus(a, AttemptStatus.Invited, "New access code issued", staffId);
        a.AccessCodeHash = hasher.Hash(code);
        a.CodeExpiresAt = clock.GetUtcNow().UtcDateTime.Add(options.Value.AccessCodeLifetime);
        audit.Record("RegenerateCode", "Attempt", a.Id, before, new { a.Status, a.CodeExpiresAt });
        await db.SaveChangesAsync(ct);
        return new IssuedCodeDto(a.CandidateId, a.Id, code, a.CodeExpiresAt);
    }

    /// <summary>
    /// FR-22, FR-24: block, unlock or mark malpractice, with a reason and the staff member's password.
    /// Unlock returns the attempt to Invited or InProgress, whichever it was; the server decides which.
    /// </summary>
    private static async Task<IResult> ChangeStatusAsync(long id, ChangeStatus body, HttpContext http, AppDbContext db, ISecretHasher hasher,
        AttemptLifecycle lifecycle, IAuditTrail audit, CancellationToken ct)
    {
        var staffId = http.RequireStaffId();
        var reason = RequireReason(body.Reason);
        await RequirePasswordAsync(db, hasher, staffId, body.Password, ct);
        var a = await db.Attempts.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw ApiException.NotFound("Attempt not found.");
        var before = a.Status;

        string action;
        switch (body.To)
        {
            case AttemptStatus.Blocked:
                action = "Block";
                lifecycle.ChangeStatus(a, AttemptStatus.Blocked, reason, staffId);
                break;
            case AttemptStatus.Malpractice:
                action = "MarkMalpractice";
                lifecycle.ChangeStatus(a, AttemptStatus.Malpractice, reason, staffId);
                var open = await db.AttemptSections.Where(s => s.AttemptId == a.Id && s.Status == AttemptSectionStatus.InProgress).ToListAsync(ct);
                foreach (var s in open) await lifecycle.CloseSectionAsync(s, SectionCloseReason.Malpractice, ct);
                break;
            case AttemptStatus.Invited or AttemptStatus.InProgress:
                if (a.Status != AttemptStatus.Blocked) throw ApiException.Conflict("Only a blocked attempt can be unlocked.");
                action = "Unlock";
                var started = await db.AttemptSections.AnyAsync(s => s.AttemptId == a.Id, ct);
                lifecycle.ChangeStatus(a, started ? AttemptStatus.InProgress : AttemptStatus.Invited, reason, staffId);
                break;
            default:
                throw ApiException.BadRequest("That status can’t be set by hand.");
        }

        audit.Record(action, "Attempt", a.Id, new { Status = before }, new { a.Status, Reason = reason });
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    /// <summary>FR-23: a new attempt with a new code. Earlier attempts are never changed.</summary>
    private static async Task<IssuedCodeDto> RepermitAsync(long id, Repermit body, HttpContext http, AppDbContext db, ISecretHasher hasher,
        IAccessCodeGenerator codes, IAuditTrail audit, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var staffId = http.RequireStaffId();
        var reason = RequireReason(body.Reason);
        await RequirePasswordAsync(db, hasher, staffId, body.Password, ct);
        var last = await db.Attempts.Where(x => x.CandidateId == id).OrderByDescending(x => x.AttemptNo).FirstOrDefaultAsync(ct)
            ?? throw ApiException.NotFound("Candidate not found.");
        if (!AttemptStatusRules.HasEnded(last.Status))
            throw ApiException.Conflict("The current attempt hasn’t ended yet. Block it or mark it as malpractice first if needed.");

        var now = clock.GetUtcNow().UtcDateTime;
        var code = codes.Generate();
        var next = new Attempt
        {
            CandidateId = id,
            AttemptNo = last.AttemptNo + 1,
            AccessCodeHash = hasher.Hash(code),
            CodeExpiresAt = now.Add(options.Value.AccessCodeLifetime),
            CreatedAt = now,
        };
        db.Attempts.Add(next);

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.SaveChangesAsync(ct);
        audit.Record("Repermit", "Candidate", id, new { PreviousAttemptId = last.Id, last.AttemptNo, last.Status },
            new { AttemptId = next.Id, next.AttemptNo, Reason = reason });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return new IssuedCodeDto(id, next.Id, code, next.CodeExpiresAt);
    }

    private static string RequireReason(string? reason)
    {
        var r = reason?.Trim() ?? "";
        if (r.Length == 0) throw ApiException.BadRequest("Enter a reason.");
        if (r.Length > 500) throw ApiException.BadRequest("Keep the reason under 500 characters.");
        return r;
    }

    /// <summary>Sensitive actions ask the staff member to re-enter their password (kept from the old app).</summary>
    internal static async Task RequirePasswordAsync(AppDbContext db, ISecretHasher hasher, long staffId, string? password, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(password)) throw ApiException.BadRequest("Enter your password to confirm.");
        var hash = await db.StaffUsers.Where(u => u.Id == staffId).Select(u => u.PasswordHash).FirstAsync(ct);
        if (!hasher.Verify(password, hash)) throw ApiException.Forbidden("The password is not correct.");
    }
}
