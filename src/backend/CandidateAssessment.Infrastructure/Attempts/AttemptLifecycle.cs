using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Domain.Rules;
using CandidateAssessment.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Infrastructure.Attempts;

/// <summary>
/// Status changes and section closing, shared by the API and the deadline job so the rules live in one place.
/// Changes are added to the context; the caller saves them.
/// </summary>
public sealed class AttemptLifecycle(AppDbContext db, TimeProvider clock)
{
    private DateTime Now => clock.GetUtcNow().UtcDateTime;

    /// <summary>Changes an attempt's status and writes the status_change row (design doc, Candidate status lifecycle).</summary>
    public void ChangeStatus(Attempt attempt, AttemptStatus to, string? reason, long? changedById)
    {
        if (attempt.Status == to) return;
        AttemptStatusRules.EnsureCanChange(attempt.Status, to);
        db.StatusChanges.Add(new StatusChange
        {
            AttemptId = attempt.Id,
            FromStatus = attempt.Status,
            ToStatus = to,
            Reason = reason,
            ChangedById = changedById,
            CreatedAt = Now,
        });
        attempt.Status = to;
    }

    /// <summary>
    /// FR-12, FR-16, FR-17: closes a section and stores its score. Unanswered questions score zero.
    /// The finish time never goes past the deadline.
    /// </summary>
    public async Task CloseSectionAsync(AttemptSection section, SectionCloseReason reason, CancellationToken ct = default)
    {
        if (section.Status == AttemptSectionStatus.Closed) return;

        var answers = await db.AttemptQuestions
            .Where(q => q.AttemptSectionId == section.Id)
            .Select(q => new { q.QuestionVersionId, Chosen = q.Response == null ? null : q.Response.QuestionOptionId })
            .ToListAsync(ct);
        var versionIds = answers.Select(a => a.QuestionVersionId).ToList();
        var versions = await db.QuestionVersions.Include(v => v.Options)
            .Where(v => versionIds.Contains(v.Id))
            .ToDictionaryAsync(v => v.Id, ct);

        section.Score = Scoring.Score(answers.Select(a => (versions[a.QuestionVersionId], a.Chosen)));
        section.MaxScore = answers.Count;
        section.Status = AttemptSectionStatus.Closed;
        section.CloseReason = reason;
        section.FinishedAt = Now < section.DeadlineAt ? Now : section.DeadlineAt;
    }

    /// <summary>Marks the attempt Completed once every section has been closed.</summary>
    public async Task CompleteIfDoneAsync(Attempt attempt, CancellationToken ct = default)
    {
        if (attempt.Status != AttemptStatus.InProgress) return;
        var sectionCount = await db.Sections.CountAsync(ct);
        // A tracking query returns the instances already in memory, so sections closed earlier in this
        // unit of work (not saved yet) are counted with their new status.
        var sections = await db.AttemptSections.Where(s => s.AttemptId == attempt.Id).ToListAsync(ct);
        if (sections.Count(s => s.Status == AttemptSectionStatus.Closed) >= sectionCount)
            ChangeStatus(attempt, AttemptStatus.Completed, null, null);
    }
}
