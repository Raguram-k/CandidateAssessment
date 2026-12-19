using CandidateAssessment.Domain;
using CandidateAssessment.Infrastructure.Attempts;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Infrastructure.BackgroundJobs;

/// <summary>
/// Runs every 30 seconds:
/// closes sections whose deadline (plus grace) has passed, scoring them with reason TimeUp (FR-12), and
/// marks invited attempts Expired when their access code runs out before the candidate starts (FR-3).
/// </summary>
public sealed class DeadlineJob(IServiceScopeFactory scopes, TimeProvider clock, ILogger<DeadlineJob> log) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromSeconds(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval, clock);
        do
        {
            try { await RunOnceAsync(stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception ex) { log.LogError(ex, "Deadline job failed; it will retry on the next run."); }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    public async Task RunOnceAsync(CancellationToken ct)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var lifecycle = scope.ServiceProvider.GetRequiredService<AttemptLifecycle>();
        var options = scope.ServiceProvider.GetRequiredService<IOptions<AssessmentOptions>>().Value;
        var now = clock.GetUtcNow().UtcDateTime;
        var cutoff = now.AddSeconds(-options.DeadlineGraceSeconds);

        var overdue = await db.AttemptSections
            .Where(s => s.Status == AttemptSectionStatus.InProgress && s.DeadlineAt < cutoff)
            .ToListAsync(ct);
        foreach (var section in overdue)
            await lifecycle.CloseSectionAsync(section, SectionCloseReason.TimeUp, ct);

        var attemptIds = overdue.Select(s => s.AttemptId).Distinct().ToList();
        var attempts = await db.Attempts.Where(a => attemptIds.Contains(a.Id)).ToListAsync(ct);
        foreach (var attempt in attempts)
            await lifecycle.CompleteIfDoneAsync(attempt, ct);

        var expired = await db.Attempts
            .Where(a => a.Status == AttemptStatus.Invited && a.CodeExpiresAt < now)
            .ToListAsync(ct);
        foreach (var attempt in expired)
            lifecycle.ChangeStatus(attempt, AttemptStatus.Expired, "Access code expired before the test was started", null);

        if (overdue.Count + expired.Count == 0) return;
        await db.SaveChangesAsync(ct);
        log.LogInformation("Deadline job closed {Sections} section(s) and expired {Attempts} attempt(s).", overdue.Count, expired.Count);
    }
}
