using System.Text.RegularExpressions;
using CandidateAssessment.Api.Common;
using CandidateAssessment.Api.Features.Attempts;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Api.Features.Staff;

public record StaffAccountDto(long Id, string Username, string DisplayName, IReadOnlyList<StaffRole> Roles, bool IsActive, DateTime CreatedAt, bool IsLocked);
public record CreateStaff(string? Username, string? DisplayName, string? Password, IReadOnlyList<StaffRole>? Roles, string? ConfirmPassword);
public record UpdateStaff(string? DisplayName, IReadOnlyList<StaffRole>? Roles, bool IsActive, string? ConfirmPassword);
public record ResetPassword(string? NewPassword, string? ConfirmPassword);
public record ChangeOwnPassword(string? CurrentPassword, string? NewPassword);

/// <summary>
/// Users and roles (design doc): super admins manage staff accounts and roles. One person can hold several roles.
/// Every change needs the super admin's own password again, and the last active super admin can't be removed.
/// </summary>
public static partial class StaffUsersEndpoints
{
    public const int MinPasswordLength = 12; // FR-5

    [GeneratedRegex(@"^[a-zA-Z0-9._-]{3,64}$")]
    private static partial Regex UsernamePattern();

    public static void MapStaffUsers(this RouteGroupBuilder staff)
    {
        var g = staff.MapGroup("/users").RequireAuthorization(Common.Auth.SuperAdminPolicy);
        g.MapGet("", ListAsync);
        g.MapPost("", CreateAsync);
        g.MapPut("/{id:long}", UpdateAsync);
        g.MapPost("/{id:long}/password", ResetAsync);

        staff.MapPost("/session/password", ChangeOwnAsync).RequireAuthorization(Common.Auth.StaffPolicy);
    }

    private static async Task<List<StaffAccountDto>> ListAsync(AppDbContext db, TimeProvider clock, CancellationToken ct)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var users = await db.StaffUsers.AsNoTracking().Include(u => u.Roles).OrderBy(u => u.Username).ToListAsync(ct);
        return users.Select(u => ToDto(u, now)).ToList();
    }

    private static async Task<StaffAccountDto> CreateAsync(CreateStaff body, HttpContext http, AppDbContext db, ISecretHasher hasher,
        IAuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var me = http.RequireStaffId();
        await AttemptsEndpoints.RequirePasswordAsync(db, hasher, me, body.ConfirmPassword, ct);
        var username = body.Username?.Trim() ?? "";
        if (!UsernamePattern().IsMatch(username))
            throw ApiException.BadRequest("Username must be 3 to 64 characters: letters, numbers, dot, dash or underscore.");
        var displayName = RequireDisplayName(body.DisplayName);
        var roles = RequireRoles(body.Roles);
        RequireStrongPassword(body.Password, username);
        if (await db.StaffUsers.AnyAsync(u => u.Username == username, ct)) throw ApiException.Conflict("That username is already taken.");

        var now = clock.GetUtcNow().UtcDateTime;
        var user = new StaffUser
        {
            Username = username,
            DisplayName = displayName,
            PasswordHash = hasher.Hash(body.Password!),
            Roles = roles.Select(r => new StaffUserRole { Role = r, CreatedAt = now }).ToList(),
            CreatedAt = now,
        };
        db.StaffUsers.Add(user);
        await db.SaveChangesAsync(ct);
        audit.Record("CreateStaff", "StaffUser", user.Id, null, new { user.Username, user.DisplayName, Roles = roles });
        await db.SaveChangesAsync(ct);
        return ToDto(user, now);
    }

    private static async Task<StaffAccountDto> UpdateAsync(long id, UpdateStaff body, HttpContext http, AppDbContext db, ISecretHasher hasher,
        IAuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var me = http.RequireStaffId();
        await AttemptsEndpoints.RequirePasswordAsync(db, hasher, me, body.ConfirmPassword, ct);
        var user = await db.StaffUsers.Include(u => u.Roles).FirstOrDefaultAsync(u => u.Id == id, ct) ?? throw ApiException.NotFound("Account not found.");
        var displayName = RequireDisplayName(body.DisplayName);
        var roles = RequireRoles(body.Roles);

        var wasSuperAdmin = user.IsActive && user.HasRole(StaffRole.SuperAdmin);
        var staysSuperAdmin = body.IsActive && roles.Contains(StaffRole.SuperAdmin);
        if (id == me && !body.IsActive) throw ApiException.Conflict("You can’t deactivate your own account.");
        if (id == me && !staysSuperAdmin) throw ApiException.Conflict("You can’t remove your own super admin role. Ask another super admin.");
        if (wasSuperAdmin && !staysSuperAdmin &&
            !await db.StaffUsers.AnyAsync(u => u.Id != id && u.IsActive && u.Roles.Any(r => r.Role == StaffRole.SuperAdmin), ct))
            throw ApiException.Conflict("At least one active super admin must remain.");

        var before = new { user.DisplayName, Roles = user.Roles.Select(r => r.Role).Order().ToList(), user.IsActive };
        user.DisplayName = displayName;
        user.IsActive = body.IsActive;
        var now = clock.GetUtcNow().UtcDateTime;
        db.StaffUserRoles.RemoveRange(user.Roles.Where(r => !roles.Contains(r.Role)));
        foreach (var r in roles.Where(r => !user.HasRole(r))) user.Roles.Add(new StaffUserRole { Role = r, CreatedAt = now });
        if (body.IsActive) user.Lockout.Reset();
        audit.Record(body.IsActive ? "UpdateStaff" : "DeactivateStaff", "StaffUser", user.Id, before,
            new { user.DisplayName, Roles = roles.Order().ToList(), user.IsActive });
        await db.SaveChangesAsync(ct);
        user.Roles.RemoveAll(r => !roles.Contains(r.Role));
        return ToDto(user, now);
    }

    /// <summary>Sets a new password for someone who has forgotten theirs. It also clears a sign-in lock.</summary>
    private static async Task<IResult> ResetAsync(long id, ResetPassword body, HttpContext http, AppDbContext db, ISecretHasher hasher,
        IAuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var me = http.RequireStaffId();
        await AttemptsEndpoints.RequirePasswordAsync(db, hasher, me, body.ConfirmPassword, ct);
        var user = await db.StaffUsers.FirstOrDefaultAsync(u => u.Id == id, ct) ?? throw ApiException.NotFound("Account not found.");
        RequireStrongPassword(body.NewPassword, user.Username);
        user.PasswordHash = hasher.Hash(body.NewPassword!);
        user.PasswordChangedAt = clock.GetUtcNow().UtcDateTime;
        user.Lockout.Reset();
        audit.Record("ResetPassword", "StaffUser", user.Id); // never the password itself
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    private static async Task<IResult> ChangeOwnAsync(ChangeOwnPassword body, HttpContext http, AppDbContext db, ISecretHasher hasher,
        IAuditTrail audit, TimeProvider clock, CancellationToken ct)
    {
        var me = http.RequireStaffId();
        var user = await db.StaffUsers.FirstAsync(u => u.Id == me, ct);
        if (string.IsNullOrEmpty(body.CurrentPassword) || !hasher.Verify(body.CurrentPassword, user.PasswordHash))
            throw ApiException.Forbidden("Your current password is not correct.");
        RequireStrongPassword(body.NewPassword, user.Username);
        if (body.NewPassword == body.CurrentPassword) throw ApiException.BadRequest("Choose a password you haven’t used here before.");
        user.PasswordHash = hasher.Hash(body.NewPassword!);
        user.PasswordChangedAt = clock.GetUtcNow().UtcDateTime;
        audit.Record("ChangeOwnPassword", "StaffUser", user.Id);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    internal static string RequireDisplayName(string? name)
    {
        var n = name?.Trim() ?? "";
        if (n.Length is 0 or > 100) throw ApiException.BadRequest("Enter a display name of up to 100 characters.");
        return n;
    }

    private static List<StaffRole> RequireRoles(IReadOnlyList<StaffRole>? roles)
    {
        var r = (roles ?? []).Where(Enum.IsDefined).Distinct().ToList();
        if (r.Count == 0) throw ApiException.BadRequest("Give the account at least one role.");
        return r;
    }

    private static void RequireStrongPassword(string? password, string username)
    {
        if (string.IsNullOrEmpty(password) || password.Length < MinPasswordLength)
            throw ApiException.BadRequest($"The password must be at least {MinPasswordLength} characters.");
        if (password.Length > 128) throw ApiException.BadRequest("The password must be at most 128 characters.");
        if (password.Contains(username, StringComparison.OrdinalIgnoreCase))
            throw ApiException.BadRequest("The password must not contain the username.");
    }

    private static StaffAccountDto ToDto(StaffUser u, DateTime now) =>
        new(u.Id, u.Username, u.DisplayName, u.Roles.Select(r => r.Role).Order().ToList(), u.IsActive, u.CreatedAt, u.Lockout.IsLocked(now));
}
