using System.Text.Json;
using CandidateAssessment.Api.Common;
using CandidateAssessment.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Api.Features.Audit;

public record AuditEntryDto(long Id, DateTime At, string Actor, string Action, string Entity, string EntityId, JsonElement? Before, JsonElement? After);

/// <summary>FR-37: the audit log is read-only and only super admins can view it. Writes happen through IAuditTrail.</summary>
public static class AuditEndpoints
{
    private const int MaxRows = 500;

    public static void MapAudit(this RouteGroupBuilder staff)
    {
        staff.MapGet("/audit", ListAsync).RequireAuthorization(Common.Auth.SuperAdminPolicy);
    }

    private static async Task<List<AuditEntryDto>> ListAsync([FromQuery] string? actor, [FromQuery] string? entity,
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, AppDbContext db, CancellationToken ct)
    {
        var q = from a in db.AuditLogs.AsNoTracking()
                join u in db.StaffUsers on a.ActorId equals u.Id into users
                from u in users.DefaultIfEmpty()
                select new { a, Username = u == null ? null : u.Username };
        if (!string.IsNullOrWhiteSpace(actor)) q = q.Where(x => x.Username != null && x.Username.Contains(actor.Trim()));
        if (!string.IsNullOrWhiteSpace(entity)) q = q.Where(x => x.a.EntityName == entity);
        if (from is { } f) { var d = f.ToDateTime(TimeOnly.MinValue); q = q.Where(x => x.a.CreatedAt >= d); }
        if (to is { } t) { var d = t.AddDays(1).ToDateTime(TimeOnly.MinValue); q = q.Where(x => x.a.CreatedAt < d); }

        var rows = await q.OrderByDescending(x => x.a.CreatedAt).ThenByDescending(x => x.a.Id).Take(MaxRows).ToListAsync(ct);
        return rows.Select(x => new AuditEntryDto(x.a.Id, x.a.CreatedAt, x.Username ?? "system", x.a.Action, x.a.EntityName, x.a.EntityId ?? "",
            Parse(x.a.BeforeJson), Parse(x.a.AfterJson))).ToList();
    }

    private static JsonElement? Parse(string? json) => json is null ? null : JsonDocument.Parse(json).RootElement.Clone();
}
