using CandidateAssessment.Domain.Rules;

namespace CandidateAssessment.Domain.Entities;

public class StaffUser : Entity
{
    public required string Username { get; set; }
    public required string DisplayName { get; set; }
    public required string PasswordHash { get; set; }
    public bool IsActive { get; set; } = true;
    public SignInLockout Lockout { get; set; } = new();
    public List<StaffUserRole> Roles { get; set; } = [];
    /// <summary>The current sign-in, and the one before it (shown on the profile so people can spot use they don't recognise).</summary>
    public DateTime? LastSignInAt { get; set; }
    public DateTime? PreviousSignInAt { get; set; }
    /// <summary>Last time the password was set, by its owner or by a super admin. Null: unchanged since the account was created.</summary>
    public DateTime? PasswordChangedAt { get; set; }

    public bool HasRole(StaffRole role) => Roles.Any(r => r.Role == role);
}

public class StaffUserRole : Entity
{
    public long StaffUserId { get; set; }
    public StaffRole Role { get; set; }
}

public class Candidate : Entity
{
    public required string Name { get; set; }
    /// <summary>10 digits, starting 6-9. Unique. See <see cref="PhoneNumber"/>.</summary>
    public required string Phone { get; set; }
    public string? Email { get; set; }
    /// <summary>How they came to apply, and who or what referred them (employee, consultancy, portal...). Both optional.</summary>
    public ReferralSource? Referral { get; set; }
    public string? ReferredBy { get; set; }
    public long CreatedById { get; set; }
    /// <summary>FR-4: failed access-code sign-ins, counted per person rather than per attempt.</summary>
    public SignInLockout Lockout { get; set; } = new();
    public List<Attempt> Attempts { get; set; } = [];
    public CandidateCv? Cv { get; set; }
}

/// <summary>The candidate's CV: one file per candidate (a new upload replaces it). PDF, DOC or DOCX, checked by content.</summary>
public class CandidateCv : Entity
{
    public long CandidateId { get; set; }
    public required string FileName { get; set; }
    public required string ContentType { get; set; }
    public long SizeBytes { get; set; }
    public required byte[] Content { get; set; }
    public long UploadedById { get; set; }
}
