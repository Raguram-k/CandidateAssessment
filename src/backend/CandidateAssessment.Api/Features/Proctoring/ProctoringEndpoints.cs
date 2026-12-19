using CandidateAssessment.Api.Common;
using CandidateAssessment.Api.Features.TestEngine;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Api.Features.Proctoring;

public record ProctorEventDto(ProctorEventType Type, DateTime OccurredAt, string? Detail);
public record EventBatch(IReadOnlyList<ProctorEventDto>? Events);

/// <summary>FR-18 to FR-20. Events are stored one row each; counts and flags are worked out from them.</summary>
public static class ProctoringEndpoints
{
    private const int MaxBatch = 200;

    public static void MapProctoring(this RouteGroupBuilder candidate)
    {
        candidate.MapPost("/sections/{id:long}/events", ReceiveAsync).RequireAuthorization(Common.Auth.CandidatePolicy);
    }

    private static async Task<IResult> ReceiveAsync(long id, EventBatch body, HttpContext http, AppDbContext db,
        IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var attempt = await TestEngineEndpoints.OwnAttemptAsync(http, db, ct);
        var section = await TestEngineEndpoints.OwnSectionAsync(id, attempt, db, ct);
        var events = body.Events ?? [];
        if (events.Count > MaxBatch) throw ApiException.BadRequest($"Send at most {MaxBatch} events at a time.");

        // Events sent while the page closes can arrive just after the deadline; later ones are ignored.
        var latest = (section.FinishedAt ?? section.DeadlineAt).AddSeconds(options.Value.DeadlineGraceSeconds + 30);
        foreach (var e in events)
        {
            if (!Enum.IsDefined(e.Type)) continue;
            var at = e.OccurredAt.ToUniversalTime();
            // The browser clock is not trusted beyond the section's own time window.
            if (at < section.StartedAt || at > now) at = now;
            if (at > latest) continue;
            db.ProctorEvents.Add(new ProctorEvent
            {
                AttemptSectionId = section.Id,
                Type = e.Type,
                OccurredAt = at,
                Detail = e.Detail is { Length: > 500 } d ? d[..500] : e.Detail,
                CreatedAt = now,
            });
        }
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    /// <summary>FR-20: a section is flagged when its tab switches exceed the threshold. A flag never ends the test.</summary>
    public static async Task<HashSet<long>> FlaggedSectionIdsAsync(AppDbContext db, int threshold, IReadOnlyCollection<long>? sectionIds, CancellationToken ct)
    {
        var q = db.ProctorEvents.Where(e => e.Type == ProctorEventType.TabHidden);
        if (sectionIds is not null) q = q.Where(e => sectionIds.Contains(e.AttemptSectionId));
        var ids = await q.GroupBy(e => e.AttemptSectionId)
            .Where(g => g.Count() > threshold)
            .Select(g => g.Key).ToListAsync(ct);
        return [.. ids];
    }
}
