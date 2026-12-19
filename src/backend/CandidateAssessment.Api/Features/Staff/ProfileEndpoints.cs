using CandidateAssessment.Api.Common;
using CandidateAssessment.Domain;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Api.Features.Staff;

public record ProfileActivity(string Action, string EntityName, string? EntityId, DateTime At);
public record ProfileDto(
    string Username, string DisplayName, IReadOnlyList<StaffRole> Roles, DateTime CreatedAt,
    DateTime? LastSignInAt, DateTime? PreviousSignInAt, DateTime? PasswordChangedAt,
    IReadOnlyList<ProfileActivity> RecentActivity);
public record UpdateProfile(string? DisplayName);

/// <summary>
/// Every staff member's own account: who they are, their roles, recent sign-ins and their own recent actions.
/// They can change their display name here (and their password via /session/password). Roles, username and
/// active state stay with super admins.
/// </summary>
public static class ProfileEndpoints
{
    private const int ActivityRows = 10;

    public static void MapProfile(this RouteGroupBuilder staff)
    {
        var g = staff.MapGroup("/profile").RequireAuthorization(Common.Auth.StaffPolicy);
        g.MapGet("", GetAsync);
        g.MapPut("", UpdateAsync);
    }

    private static async Task<ProfileDto> GetAsync(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var me = http.RequireStaffId();
        var user = await db.StaffUsers.AsNoTracking().Include(u => u.Roles).FirstAsync(u => u.Id == me, ct);
        var activity = await db.AuditLogs.AsNoTracking()
            .Where(a => a.ActorId == me)
            .OrderByDescending(a => a.CreatedAt).ThenByDescending(a => a.Id)
            .Take(ActivityRows)
            .Select(a => new ProfileActivity(a.Action, a.EntityName, a.EntityId, a.CreatedAt))
            .ToListAsync(ct);
        return new ProfileDto(user.Username, user.DisplayName, user.Roles.Select(r => r.Role).Order().ToList(), user.CreatedAt,
            user.LastSignInAt, user.PreviousSignInAt, user.PasswordChangedAt, activity);
    }

    private static async Task<ProfileDto> UpdateAsync(UpdateProfile body, HttpContext http, AppDbContext db, IAuditTrail audit,
        CancellationToken ct)
    {
        var me = http.RequireStaffId();
        var name = StaffUsersEndpoints.RequireDisplayName(body.DisplayName);
        var user = await db.StaffUsers.Include(u => u.Roles).FirstAsync(u => u.Id == me, ct);
        if (user.DisplayName != name)
        {
            audit.Record("UpdateOwnProfile", "StaffUser", user.Id, new { user.DisplayName }, new { DisplayName = name });
            user.DisplayName = name;
            await db.SaveChangesAsync(ct);
            // The sign-in cookie carries the display name: reissue it so it matches.
            await http.SignInStaffAsync(Common.Auth.StaffPrincipal(user.Id, user.Username, user.DisplayName, user.Roles.Select(r => r.Role)));
        }
        return await GetAsync(http, db, ct);
    }
}
