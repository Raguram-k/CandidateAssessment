namespace CandidateAssessment.Domain.Rules;

/// <summary>
/// The attempt status lifecycle from the design doc. Completed and Malpractice are final.
/// Every change must also be written to status_change (see <see cref="Entities.StatusChange"/>).
/// </summary>
public static class AttemptStatusRules
{
    private static readonly Dictionary<AttemptStatus, AttemptStatus[]> Allowed = new()
    {
        [AttemptStatus.Invited] = [AttemptStatus.InProgress, AttemptStatus.Blocked, AttemptStatus.Expired, AttemptStatus.Malpractice],
        [AttemptStatus.InProgress] = [AttemptStatus.Completed, AttemptStatus.Blocked, AttemptStatus.Malpractice],
        // Unlock returns the attempt to where it was before it was blocked.
        [AttemptStatus.Blocked] = [AttemptStatus.Invited, AttemptStatus.InProgress, AttemptStatus.Malpractice],
        // Regenerating the access code of an expired attempt re-opens it.
        [AttemptStatus.Expired] = [AttemptStatus.Invited],
        [AttemptStatus.Completed] = [],
        [AttemptStatus.Malpractice] = [],
    };

    public static bool CanChange(AttemptStatus from, AttemptStatus to) => Allowed[from].Contains(to);

    public static void EnsureCanChange(AttemptStatus from, AttemptStatus to)
    {
        if (!CanChange(from, to))
            throw new DomainRuleException($"An attempt cannot go from {from} to {to}.");
    }

    /// <summary>FR-23: only an attempt that has ended can be re-permitted.</summary>
    public static bool HasEnded(AttemptStatus status) =>
        status is AttemptStatus.Completed or AttemptStatus.Expired or AttemptStatus.Malpractice;

    /// <summary>A candidate may sign in only while the attempt is open.</summary>
    public static bool AllowsCandidateSignIn(AttemptStatus status) =>
        status is AttemptStatus.Invited or AttemptStatus.InProgress;

    /// <summary>FR-3: a code can be regenerated while the attempt can still be taken, or to re-open an expired one.</summary>
    public static bool AllowsCodeRegeneration(AttemptStatus status) =>
        status is AttemptStatus.Invited or AttemptStatus.InProgress or AttemptStatus.Blocked or AttemptStatus.Expired;
}
