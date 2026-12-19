using CandidateAssessment.Api.Common;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Domain.Rules;
using CandidateAssessment.Infrastructure.Attempts;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Security;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Api.Features.Auth;

public record StaffSignIn(string? Username, string? Password);
public record StaffUserDto(string Username, string DisplayName, IReadOnlyList<StaffRole> Roles);
public record CandidateSignIn(string? Phone, string? AccessCode);

/// <summary>FR-2 to FR-5: staff password sign-in and candidate access-code sign-in, as separate sessions.</summary>
public static class AuthEndpoints
{
    // Verified against when the phone number is unknown, so a wrong number takes as long as a wrong code.
    private static string? _dummyHash;

    public static void MapAuth(this RouteGroupBuilder candidate, RouteGroupBuilder staff)
    {
        staff.MapPost("/session", StaffSignInAsync).AllowAnonymous();
        staff.MapGet("/session", Me).RequireAuthorization(Common.Auth.StaffPolicy);
        staff.MapDelete("/session", async (HttpContext http) =>
        {
            await http.SignOutAsync(Common.Auth.StaffScheme);
            return Results.NoContent();
        }).AllowAnonymous();

        candidate.MapPost("/session", CandidateSignInAsync).AllowAnonymous();
        candidate.MapDelete("/session", async (HttpContext http) =>
        {
            await http.SignOutAsync(Common.Auth.CandidateScheme);
            return Results.NoContent();
        }).AllowAnonymous();
    }

    private static async Task<StaffUserDto> StaffSignInAsync(StaffSignIn body, HttpContext http, AppDbContext db,
        ISecretHasher hasher, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var o = options.Value;
        var now = clock.GetUtcNow().UtcDateTime;
        var username = body.Username?.Trim() ?? "";
        if (username.Length == 0 || string.IsNullOrEmpty(body.Password))
            throw ApiException.BadRequest("Enter your username and password.");

        var user = await db.StaffUsers.Include(u => u.Roles).FirstOrDefaultAsync(u => u.Username == username, ct);
        if (user is null || !user.IsActive)
        {
            hasher.Verify(body.Password, _dummyHash ??= hasher.Hash("not-a-real-password"));
            throw ApiException.Unauthorized("The username or password is not correct.");
        }
        if (user.Lockout.IsLocked(now))
            throw ApiException.TooMany($"Too many failed attempts. Try again in {Minutes(user.Lockout.LockedUntil!.Value - now)}.");

        if (!hasher.Verify(body.Password, user.PasswordHash))
        {
            user.Lockout.RegisterFailure(now, o.SignInMaxFailures, o.SignInLockDuration);
            await db.SaveChangesAsync(ct);
            throw user.Lockout.IsLocked(now)
                ? ApiException.TooMany($"Too many failed attempts. Sign-in is locked for {o.SignInLockMinutes} minutes.")
                : ApiException.Unauthorized("The username or password is not correct.");
        }

        user.Lockout.Reset();
        user.PreviousSignInAt = user.LastSignInAt;
        user.LastSignInAt = now;
        await db.SaveChangesAsync(ct);
        var roles = user.Roles.Select(r => r.Role).ToList();
        await http.SignInStaffAsync(Common.Auth.StaffPrincipal(user.Id, user.Username, user.DisplayName, roles));
        return new StaffUserDto(user.Username, user.DisplayName, roles);
    }

    private static async Task<StaffUserDto> Me(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var id = http.RequireStaffId();
        var user = await db.StaffUsers.AsNoTracking().Include(u => u.Roles).FirstAsync(u => u.Id == id, ct);
        return new StaffUserDto(user.Username, user.DisplayName, user.Roles.Select(r => r.Role).ToList());
    }

    private static async Task<IResult> CandidateSignInAsync(CandidateSignIn body, HttpContext http, AppDbContext db,
        ISecretHasher hasher, AttemptLifecycle lifecycle, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var o = options.Value;
        var now = clock.GetUtcNow().UtcDateTime;
        var phone = PhoneNumber.Normalize(body.Phone);
        var code = AccessCodeGenerator.Normalize(body.AccessCode);
        if (!PhoneNumber.IsValid(phone) || code.Length == 0)
            throw ApiException.BadRequest("Enter your 10-digit mobile number and your access code.");

        var candidate = await db.Candidates.FirstOrDefaultAsync(c => c.Phone == phone, ct);
        var attempt = candidate is null ? null : await db.Attempts
            .Where(a => a.CandidateId == candidate.Id).OrderByDescending(a => a.AttemptNo).FirstOrDefaultAsync(ct);

        if (candidate is null || attempt is null)
        {
            hasher.Verify(code, _dummyHash ??= hasher.Hash("not-a-real-password"));
            throw ApiException.Unauthorized("The phone number or access code is not correct.");
        }
        if (candidate.Lockout.IsLocked(now))
            throw ApiException.TooMany($"Too many failed attempts. Try again in {Minutes(candidate.Lockout.LockedUntil!.Value - now)}.");

        if (!hasher.Verify(code, attempt.AccessCodeHash))
        {
            candidate.Lockout.RegisterFailure(now, o.SignInMaxFailures, o.SignInLockDuration);
            await db.SaveChangesAsync(ct);
            throw candidate.Lockout.IsLocked(now)
                ? ApiException.TooMany($"Too many failed attempts. Sign-in is locked for {o.SignInLockMinutes} minutes.")
                : ApiException.Unauthorized("The phone number or access code is not correct.");
        }
        candidate.Lockout.Reset();

        if (attempt.Status == AttemptStatus.Invited && attempt.CodeExpiresAt < now)
        {
            lifecycle.ChangeStatus(attempt, AttemptStatus.Expired, "Access code expired before the test was started", null);
            await db.SaveChangesAsync(ct);
        }
        if (attempt.Status == AttemptStatus.Expired)
            throw ApiException.Forbidden("This access code has expired. Please ask the recruitment team for a new one.");
        if (!AttemptStatusRules.AllowsCandidateSignIn(attempt.Status))
            throw ApiException.Forbidden("This test is no longer available. Please contact the recruitment team.");

        // FR-14: signing in again while a section is open resumes it. The number of resumes is limited.
        var hasOpenSection = await db.AttemptSections.AnyAsync(
            s => s.AttemptId == attempt.Id && s.Status == AttemptSectionStatus.InProgress && s.DeadlineAt > now, ct);
        if (hasOpenSection)
        {
            // Each admin unlock is an approval for one more resume.
            var unlocks = await db.StatusChanges.CountAsync(c => c.AttemptId == attempt.Id && c.FromStatus == AttemptStatus.Blocked
                && (c.ToStatus == AttemptStatus.InProgress || c.ToStatus == AttemptStatus.Invited), ct);
            if (attempt.ResumeCount >= o.AllowedResumes + unlocks)
            {
                lifecycle.ChangeStatus(attempt, AttemptStatus.Blocked, "Resume limit reached", null);
                await db.SaveChangesAsync(ct);
                throw ApiException.Forbidden("You have already resumed this test. Please contact the recruitment team to continue.");
            }
            attempt.ResumeCount++;
        }

        await db.SaveChangesAsync(ct);
        await http.SignInCandidateAsync(Common.Auth.CandidatePrincipal(attempt.Id, attempt.AccessCodeHash));
        return Results.NoContent();
    }

    private static string Minutes(TimeSpan t)
    {
        var m = Math.Max(1, (int)Math.Ceiling(t.TotalMinutes));
        return m == 1 ? "1 minute" : $"{m} minutes";
    }
}
