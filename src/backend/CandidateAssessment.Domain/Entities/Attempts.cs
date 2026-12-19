namespace CandidateAssessment.Domain.Entities;

public class Attempt : Entity
{
    public long CandidateId { get; set; }
    public Candidate? Candidate { get; set; }
    public int AttemptNo { get; set; }
    public AttemptStatus Status { get; set; } = AttemptStatus.Invited;
    public required string AccessCodeHash { get; set; }
    public DateTime CodeExpiresAt { get; set; }
    public int ResumeCount { get; set; }
    /// <summary>FR-6: when the candidate accepted the instructions. Null until then.</summary>
    public DateTime? InstructionsAcceptedAt { get; set; }
    public List<AttemptSection> Sections { get; set; } = [];
    public List<InterviewFeedback> Feedback { get; set; } = [];
}

public class AttemptSection : Entity
{
    public long AttemptId { get; set; }
    public long SectionId { get; set; }
    public Section? Section { get; set; }
    public long? LanguageId { get; set; }
    public long QuestionSetId { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime DeadlineAt { get; set; }
    public DateTime? FinishedAt { get; set; }
    public SectionCloseReason? CloseReason { get; set; }
    public AttemptSectionStatus Status { get; set; } = AttemptSectionStatus.InProgress;
    public int? Score { get; set; }
    public int MaxScore { get; set; }
    public List<AttemptQuestion> Questions { get; set; } = [];
    public List<ProctorEvent> ProctorEvents { get; set; } = [];
}

/// <summary>The shuffle for one candidate section, stored once so a refresh shows the same order.</summary>
public class AttemptQuestion : Entity
{
    public long AttemptSectionId { get; set; }
    public long QuestionVersionId { get; set; }
    public QuestionVersion? QuestionVersion { get; set; }
    public int Position { get; set; }
    /// <summary>Option ids in display order, comma separated.</summary>
    public required string OptionOrder { get; set; }
    public Response? Response { get; set; }
}

public class Response : Entity
{
    public long AttemptQuestionId { get; set; }
    /// <summary>Null when the candidate skipped the question (only if skipping is allowed, FR-11).</summary>
    public long? QuestionOptionId { get; set; }
    public DateTime AnsweredAt { get; set; }
}

public class ProctorEvent : Entity
{
    public long AttemptSectionId { get; set; }
    public ProctorEventType Type { get; set; }
    public DateTime OccurredAt { get; set; }
    public string? Detail { get; set; }
}

public class InterviewFeedback : Entity
{
    public long AttemptId { get; set; }
    /// <summary>1, 2 or 3.</summary>
    public int RoundNo { get; set; }
    public long InterviewerId { get; set; }
    /// <summary>The interviewer as entered on the form (FR-26). InterviewerId is the staff user who wrote it.</summary>
    public string InterviewerName { get; set; } = string.Empty;
    public required string Comment { get; set; }
    public int? Rating { get; set; }
    public FeedbackOutcome? Outcome { get; set; }
    public DateTime? UpdatedAt { get; set; }
}
