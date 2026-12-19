namespace CandidateAssessment.Domain.Rules;

/// <summary>
/// Failed sign-in counter with a temporary lock (FR-4: five failures lock sign-in for 15 minutes).
/// Stored as columns on the owning row (candidate or staff user).
/// </summary>
public class SignInLockout
{
    public int FailedCount { get; set; }
    public DateTime? LockedUntil { get; set; }

    public bool IsLocked(DateTime nowUtc) => LockedUntil is { } until && until > nowUtc;

    public void RegisterFailure(DateTime nowUtc, int maxFailures, TimeSpan lockFor)
    {
        // A lock that has run out starts a fresh count.
        if (LockedUntil is { } until && until <= nowUtc)
        {
            FailedCount = 0;
            LockedUntil = null;
        }

        FailedCount++;
        if (FailedCount >= maxFailures)
        {
            LockedUntil = nowUtc.Add(lockFor);
            FailedCount = 0;
        }
    }

    public void Reset()
    {
        FailedCount = 0;
        LockedUntil = null;
    }
}
