using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace CandidateAssessment.Infrastructure.Persistence;

/// <summary>
/// Creates the first super admin when the staff table is empty, so a new database can be signed in to.
/// Username and password come from configuration (<c>Bootstrap:SuperAdmin:Username</c> and
/// <c>Bootstrap:SuperAdmin:Password</c>), normally set with <c>dotnet user-secrets</c>. Does nothing once
/// any staff account exists.
/// </summary>
public sealed class InitialSuperAdmin(AppDbContext db, ISecretHasher hasher, IConfiguration config, ILogger<InitialSuperAdmin> log)
{
    public async Task EnsureAsync(CancellationToken ct = default)
    {
        if (await db.StaffUsers.AnyAsync(ct)) return;

        var username = config["Bootstrap:SuperAdmin:Username"];
        var password = config["Bootstrap:SuperAdmin:Password"];
        if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
        {
            log.LogWarning("No staff accounts exist and Bootstrap:SuperAdmin is not configured, so nobody can sign in yet.");
            return;
        }
        if (password.Length < 12)
            throw new InvalidOperationException("Bootstrap:SuperAdmin:Password must be at least 12 characters (FR-5).");

        db.StaffUsers.Add(new StaffUser
        {
            Username = username.Trim(),
            DisplayName = "Super admin",
            PasswordHash = hasher.Hash(password),
            Roles = [new StaffUserRole { Role = StaffRole.SuperAdmin }],
        });
        await db.SaveChangesAsync(ct);
        log.LogInformation("Created the initial super admin {Username}.", username);
    }
}
