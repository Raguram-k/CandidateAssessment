using CandidateAssessment.Api.Common;
using CandidateAssessment.Api.Features.Attempts;
using CandidateAssessment.Api.Features.Proctoring;
using CandidateAssessment.Api.Features.TestEngine;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Domain.Rules;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Security;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Api.Features.Candidates;

public record SectionScoreDto(int Score, int MaxScore, string? LanguageName);
public record CandidateRowDto(long CandidateId, long AttemptId, int AttemptNo, string Name, string Phone, string? Email,
    AttemptStatus Status, DateTime RegisteredAt, DateTime CodeExpiresAt, IReadOnlyDictionary<string, SectionScoreDto> Scores,
    bool Flagged, int ResumeCount, IReadOnlyList<FeedbackOutcome?> RoundOutcomes);
public record RegisterCandidate(string? Name, string? Phone, string? Email, ReferralSource? Referral = null, string? ReferredBy = null);
public record IssuedCodeDto(long CandidateId, long AttemptId, string AccessCode, DateTime ExpiresAt);
public record SettingsDto(int SectionTimeLimitMinutes, int MinQuestionsPerSet, int TabSwitchFlagThreshold, bool AllowSkipping,
    int AllowedResumes, int AccessCodeExpiryHours);

/// <summary>FR-21 filters. Bound from the query string.</summary>
public class CandidateFilters
{
    [FromQuery] public string? Q { get; set; }
    [FromQuery] public AttemptStatus? Status { get; set; }
    [FromQuery] public DateOnly? From { get; set; }
    [FromQuery] public DateOnly? To { get; set; }
    [FromQuery] public string? Language { get; set; }
    [FromQuery] public bool? FlaggedOnly { get; set; }
    [FromQuery] public int? MinScore { get; set; }
}

/// <summary>FR-1, FR-2, FR-21: register and search candidates. One row per attempt.</summary>
public static class CandidatesEndpoints
{
    public const int MaxRows = 2000;

    public static void MapCandidates(this RouteGroupBuilder staff)
    {
        staff.MapGet("/candidates", async ([AsParameters] CandidateFilters f, AppDbContext db, IOptions<AssessmentOptions> o, CancellationToken ct) =>
            await SearchAsync(db, f, o.Value.TabSwitchFlagThreshold, ct)).RequireAuthorization(Common.Auth.AdminOrInterviewerPolicy);
        staff.MapPost("/candidates", RegisterAsync).RequireAuthorization(Common.Auth.AdminPolicy);
        staff.MapPut("/candidates/{id:long}", UpdateAsync).RequireAuthorization(Common.Auth.AdminPolicy);

        staff.MapGet("/languages", async (AppDbContext db, CancellationToken ct) =>
            await db.Languages.AsNoTracking().OrderBy(l => l.Id).Select(l => new LanguageDto(l.Code, l.Name)).ToListAsync(ct))
            .RequireAuthorization(Common.Auth.StaffPolicy);
        staff.MapGet("/readiness", TestEngineEndpoints.StaffReadinessAsync).RequireAuthorization(Common.Auth.StaffPolicy);
        staff.MapGet("/settings", (IOptions<AssessmentOptions> options) =>
        {
            var o = options.Value;
            return new SettingsDto(o.SectionTimeLimitMinutes, o.MinQuestionsPerSet, o.TabSwitchFlagThreshold, o.AllowSkipping,
                o.AllowedResumes, o.AccessCodeExpiryHours);
        }).RequireAuthorization(Common.Auth.StaffPolicy);
    }

    /// <summary>The rows behind the candidate list and the results report (FR-21, FR-34).</summary>
    public static async Task<List<CandidateRowDto>> SearchAsync(AppDbContext db, CandidateFilters f, int flagThreshold, CancellationToken ct,
        long? candidateId = null)
    {
        var q = db.Attempts.AsNoTracking().AsQueryable();
        if (candidateId is { } cid) q = q.Where(a => a.CandidateId == cid);
        var text = f.Q?.Trim();
        if (!string.IsNullOrEmpty(text))
        {
            var digits = new string(text.Where(char.IsDigit).ToArray());
            q = digits.Length >= 3
                ? q.Where(a => a.Candidate!.Phone.Contains(digits) || a.Candidate.Name.Contains(text))
                : q.Where(a => a.Candidate!.Name.Contains(text));
        }
        if (f.Status is { } status) q = q.Where(a => a.Status == status);
        if (f.From is { } from) { var d = from.ToDateTime(TimeOnly.MinValue); q = q.Where(a => a.CreatedAt >= d); }
        if (f.To is { } to) { var d = to.AddDays(1).ToDateTime(TimeOnly.MinValue); q = q.Where(a => a.CreatedAt < d); }
        if (!string.IsNullOrEmpty(f.Language))
        {
            var lang = f.Language.ToUpperInvariant();
            var langId = await db.Languages.Where(l => l.Code == lang).Select(l => (long?)l.Id).FirstOrDefaultAsync(ct);
            q = q.Where(a => a.Sections.Any(s => s.LanguageId == langId));
        }

        var rows = await q.OrderByDescending(a => a.CreatedAt).Take(MaxRows).Select(a => new
        {
            a.Id, a.AttemptNo, a.Status, a.CreatedAt, a.CodeExpiresAt, a.ResumeCount,
            CandidateId = a.Candidate!.Id, a.Candidate.Name, a.Candidate.Phone, a.Candidate.Email,
            Sections = a.Sections.Select(s => new { s.Id, s.Section!.Code, s.Status, s.Score, s.MaxScore, s.LanguageId }).ToList(),
            Feedback = a.Feedback.Select(fb => new { fb.RoundNo, fb.Outcome }).ToList(),
        }).ToListAsync(ct);

        var sectionIds = rows.SelectMany(r => r.Sections.Select(s => s.Id)).ToList();
        var flagged = await ProctoringEndpoints.FlaggedSectionIdsAsync(db, flagThreshold, sectionIds.Count <= 2000 ? sectionIds : null, ct);
        var languages = await db.Languages.AsNoTracking().ToDictionaryAsync(l => l.Id, l => l.Name, ct);

        var result = rows.Select(r => new CandidateRowDto(
            r.CandidateId, r.Id, r.AttemptNo, r.Name, r.Phone, r.Email, r.Status, r.CreatedAt, r.CodeExpiresAt,
            r.Sections.Where(s => s.Status == AttemptSectionStatus.Closed).ToDictionary(
                s => s.Code,
                s => new SectionScoreDto(s.Score ?? 0, s.MaxScore, s.LanguageId is { } l ? languages[l] : null)),
            r.Sections.Any(s => flagged.Contains(s.Id)),
            r.ResumeCount,
            [.. Enumerable.Range(1, 3).Select(n => r.Feedback.FirstOrDefault(x => x.RoundNo == n)?.Outcome)]));

        if (f.FlaggedOnly == true) result = result.Where(r => r.Flagged);
        if (f.MinScore is { } min) result = result.Where(r => r.Scores.Values.Sum(s => s.Score) >= min);
        return result.ToList();
    }

    private static async Task<IssuedCodeDto> RegisterAsync(RegisterCandidate body, HttpContext http, AppDbContext db, ISecretHasher hasher,
        IAccessCodeGenerator codes, IAuditTrail audit, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var staffId = http.RequireStaffId();
        var now = clock.GetUtcNow().UtcDateTime;
        var (name, phone, email, referral, referredBy) = ValidDetails(body);
        if (await db.Candidates.AnyAsync(c => c.Phone == phone, ct))
            throw ApiException.Conflict("A candidate with this phone number is already registered.");

        var code = codes.Generate();
        var candidate = new Candidate
        {
            Name = name, Phone = phone, Email = email, Referral = referral, ReferredBy = referredBy, CreatedById = staffId, CreatedAt = now,
        };
        var attempt = new Attempt
        {
            Candidate = candidate,
            AttemptNo = 1,
            AccessCodeHash = hasher.Hash(code),
            CodeExpiresAt = now.Add(options.Value.AccessCodeLifetime),
            CreatedAt = now,
        };
        db.Attempts.Add(attempt);

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.SaveChangesAsync(ct);
        audit.Record("Register", "Candidate", candidate.Id, null,
            new { candidate.Name, Phone = Mask(phone), candidate.Email, candidate.Referral, candidate.ReferredBy, AttemptId = attempt.Id });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return new IssuedCodeDto(candidate.Id, attempt.Id, code, attempt.CodeExpiresAt);
    }

    /// <summary>
    /// Corrects a candidate's name, phone or email (Admin). The phone is what the candidate signs in with, so a new
    /// number takes effect at their next sign-in; their access code stays the same. Audited with before and after.
    /// </summary>
    private static async Task<CandidateInfo> UpdateAsync(long id, RegisterCandidate body, AppDbContext db, IAuditTrail audit,
        CancellationToken ct)
    {
        var c = await db.Candidates.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw ApiException.NotFound("Candidate not found.");
        var (name, phone, email, referral, referredBy) = ValidDetails(body);
        if (phone != c.Phone && await db.Candidates.AnyAsync(x => x.Phone == phone && x.Id != id, ct))
            throw ApiException.Conflict("Another candidate is already registered with this phone number.");

        if (name != c.Name || phone != c.Phone || email != c.Email || referral != c.Referral || referredBy != c.ReferredBy)
        {
            audit.Record("EditCandidate", "Candidate", c.Id,
                new { c.Name, Phone = Mask(c.Phone), c.Email, c.Referral, c.ReferredBy },
                new { Name = name, Phone = Mask(phone), Email = email, Referral = referral, ReferredBy = referredBy });
            c.Name = name;
            c.Phone = phone;
            c.Email = email;
            c.Referral = referral;
            c.ReferredBy = referredBy;
            await db.SaveChangesAsync(ct);
        }
        return new CandidateInfo(c.Id, c.Name, c.Phone, c.Email);
    }

    /// <summary>
    /// The same rules for registering and editing: name 1-100 characters, a valid Indian mobile, optional email,
    /// optional referral mode and referrer (up to 100 characters).
    /// </summary>
    private static (string Name, string Phone, string? Email, ReferralSource? Referral, string? ReferredBy) ValidDetails(RegisterCandidate body)
    {
        var name = body.Name?.Trim() ?? "";
        var phone = PhoneNumber.Normalize(body.Phone);
        var email = string.IsNullOrWhiteSpace(body.Email) ? null : body.Email.Trim();
        if (name.Length is 0 or > 100) throw ApiException.BadRequest("Enter the candidate’s name (up to 100 characters).");
        if (!PhoneNumber.IsValid(phone)) throw ApiException.BadRequest("Phone number must be 10 digits and start with 6, 7, 8 or 9.");
        if (email is not null && (email.Length > 254 || !System.Net.Mail.MailAddress.TryCreate(email, out _)))
            throw ApiException.BadRequest("Enter a valid email address or leave it blank.");
        if (body.Referral is { } r && !Enum.IsDefined(r)) throw ApiException.BadRequest("Choose a referral mode from the list.");
        var referredBy = string.IsNullOrWhiteSpace(body.ReferredBy) ? null : body.ReferredBy.Trim();
        if (referredBy?.Length > 100) throw ApiException.BadRequest("Referred by is longer than 100 characters.");
        // A referrer only makes sense with a referral mode.
        if (body.Referral is null) referredBy = null;
        return (name, phone, email, body.Referral, referredBy);
    }

    /// <summary>Phone numbers are personal data: the audit log keeps only the last four digits.</summary>
    public static string Mask(string phone) => phone.Length > 4 ? new string('*', phone.Length - 4) + phone[^4..] : phone;
}
