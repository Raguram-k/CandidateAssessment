using System.ComponentModel.DataAnnotations;

namespace CandidateAssessment.Infrastructure.Settings;

/// <summary>
/// Defaults from the design doc ("configurable" requirements). Bound from the "Assessment" section of
/// configuration and checked at start-up.
/// </summary>
public class AssessmentOptions
{
    public const string Section = "Assessment";

    [Range(1, 180)] public int SectionTimeLimitMinutes { get; set; } = 20;          // FR-12
    [Range(1, 200)] public int MinQuestionsPerSet { get; set; } = 10;               // FR-33
    [Range(6, 16)] public int AccessCodeLength { get; set; } = 8;                    // FR-2
    [Range(1, 24 * 30)] public int AccessCodeExpiryHours { get; set; } = 72;         // FR-3
    [Range(1, 20)] public int SignInMaxFailures { get; set; } = 5;                   // FR-4
    [Range(1, 24 * 60)] public int SignInLockMinutes { get; set; } = 15;             // FR-4
    [Range(0, 100)] public int TabSwitchFlagThreshold { get; set; } = 3;             // FR-20
    [Range(0, 60)] public int DeadlineGraceSeconds { get; set; } = 5;                // NFR integrity
    [Range(0, 10)] public int AllowedResumes { get; set; } = 1;                      // FR-14
    public bool AllowSkipping { get; set; }                                          // FR-11
    [Range(1, 24 * 7)] public int FeedbackEditWindowHours { get; set; } = 24;        // FR-27

    public TimeSpan AccessCodeLifetime => TimeSpan.FromHours(AccessCodeExpiryHours);
    public TimeSpan SignInLockDuration => TimeSpan.FromMinutes(SignInLockMinutes);
}
