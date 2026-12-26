using CandidateAssessment.Api.Common;
using CandidateAssessment.Api.Features.TestEngine;
using CandidateAssessment.Domain;
using CandidateAssessment.Infrastructure.Attempts;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Api.Features.Candidates;

/// <summary>Staff view of one person: contact details and every attempt they have made, newest first.</summary>
public record StaffCandidateProfileDto(long Id, string Name, string Phone, string? Email, DateTime RegisteredAt, string RegisteredBy,
    bool IsLocked, DateTime? LockedUntil, int FailedSignIns, IReadOnlyList<CandidateRowDto> Attempts,
    ReferralSource? Referral, string? ReferredBy, CandidateCvDto? Cv, int ProctorEvents, int FlagThreshold);

/// <summary>The candidate's own view. Read-only and without scores (results are for the recruitment team).</summary>
public record CandidateOwnProfileDto(string Name, string PhoneMasked, string? EmailMasked, int AttemptNo, AttemptStatus Status,
    DateTime RegisteredAt, DateTime CodeExpiresAt, bool InstructionsAccepted, int TimeLimitMinutes,
    IReadOnlyList<CandidateSectionDto> Sections);

public static class CandidateProfileEndpoints
{
    public static void MapStaffCandidateProfile(this RouteGroupBuilder staff)
    {
        staff.MapGet("/candidates/{id:long}", StaffProfileAsync).RequireAuthorization(Common.Auth.AdminOrInterviewerPolicy);
        staff.MapPost("/candidates/{id:long}/unlock", UnlockAsync).RequireAuthorization(Common.Auth.AdminPolicy);
    }

    public static void MapCandidateOwnProfile(this RouteGroupBuilder candidate) =>
        candidate.MapGet("/profile", OwnProfileAsync).RequireAuthorization(Common.Auth.CandidatePolicy);

    private static async Task<StaffCandidateProfileDto> StaffProfileAsync(long id, AppDbContext db, IOptions<AssessmentOptions> options,
        TimeProvider clock, CancellationToken ct)
    {
        var c = await db.Candidates.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct)
            ?? throw ApiException.NotFound("Candidate not found.");
        var registeredBy = await db.StaffUsers.AsNoTracking().Where(u => u.Id == c.CreatedById).Select(u => u.DisplayName).FirstOrDefaultAsync(ct);
        // Same rows as the candidate list, so scores, flags and round outcomes always agree with it.
        var attempts = await CandidatesEndpoints.SearchAsync(db, new CandidateFilters(), options.Value.TabSwitchFlagThreshold, ct, candidateId: id);
        // Proctoring events across all attempts, counted as the attempt page counts them (a "back to the tab" event is not one).
        var proctorEvents = await (from e in db.ProctorEvents
                                   join s in db.AttemptSections on e.AttemptSectionId equals s.Id
                                   join a in db.Attempts on s.AttemptId equals a.Id
                                   where a.CandidateId == id && e.Type != ProctorEventType.TabVisible
                                   select e.Id).CountAsync(ct);
        var now = clock.GetUtcNow().UtcDateTime;
        var locked = c.Lockout.IsLocked(now);
        return new StaffCandidateProfileDto(c.Id, c.Name, c.Phone, c.Email, c.CreatedAt, registeredBy ?? "Unknown",
            locked, locked ? c.Lockout.LockedUntil : null, locked ? 0 : c.Lockout.FailedCount,
            attempts.OrderByDescending(a => a.AttemptNo).ToList(),
            c.Referral, c.ReferredBy, await CandidateCvEndpoints.InfoAsync(db, c.Id, ct), proctorEvents, options.Value.TabSwitchFlagThreshold);
    }

    /// <summary>
    /// FR-4: after five wrong access codes a candidate is locked out for 15 minutes. An admin who has checked who
    /// they are speaking to can lift the lock early. This also clears the count of wrong codes. Audited.
    /// </summary>
    private static async Task<IResult> UnlockAsync(long id, AppDbContext db, IAuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var c = await db.Candidates.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw ApiException.NotFound("Candidate not found.");
        if (c.Lockout.LockedUntil is null && c.Lockout.FailedCount == 0) return Results.NoContent();
        var wasLocked = c.Lockout.IsLocked(clock.GetUtcNow().UtcDateTime);
        audit.Record("UnlockCandidateSignIn", "Candidate", c.Id,
            new { c.Lockout.FailedCount, c.Lockout.LockedUntil, WasLocked = wasLocked }, new { FailedCount = 0, LockedUntil = (DateTime?)null });
        c.Lockout.Reset();
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    private static async Task<CandidateOwnProfileDto> OwnProfileAsync(HttpContext http, AppDbContext db, AttemptLifecycle lifecycle,
        IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var view = await TestEngineEndpoints.GetAttemptAsync(http, db, lifecycle, options, clock, ct);
        var attemptId = http.RequireAttemptId();
        var a = await db.Attempts.AsNoTracking().Include(x => x.Candidate).FirstAsync(x => x.Id == attemptId, ct);
        return new CandidateOwnProfileDto(a.Candidate!.Name, MaskPhone(a.Candidate.Phone), MaskEmail(a.Candidate.Email), a.AttemptNo,
            a.Status, a.CreatedAt, a.CodeExpiresAt, view.InstructionsAccepted, view.TimeLimitMinutes, view.Sections);
    }

    /// <summary>"98•••••210": enough to recognise, not enough for someone looking over the shoulder.</summary>
    internal static string MaskPhone(string phone) =>
        phone.Length < 6 ? phone : phone[..2] + new string('•', phone.Length - 5) + phone[^3..];

    internal static string? MaskEmail(string? email)
    {
        if (string.IsNullOrEmpty(email)) return null;
        var at = email.IndexOf('@');
        if (at <= 0) return email;
        var local = email[..at];
        return (local.Length <= 2 ? local[..1] + "•" : local[..2] + new string('•', Math.Min(local.Length - 2, 6))) + email[at..];
    }
}
