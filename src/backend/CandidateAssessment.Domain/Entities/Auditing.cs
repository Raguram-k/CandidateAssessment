namespace CandidateAssessment.Domain.Entities;

public class StatusChange : Entity
{
    public long AttemptId { get; set; }
    public AttemptStatus FromStatus { get; set; }
    public AttemptStatus ToStatus { get; set; }
    public string? Reason { get; set; }
    public long? ChangedById { get; set; }
}

/// <summary>Insert only.</summary>
public class AuditLog : Entity
{
    public long? ActorId { get; set; }
    public required string Action { get; set; }
    public required string EntityName { get; set; }
    public string? EntityId { get; set; }
    public string? BeforeJson { get; set; }
    public string? AfterJson { get; set; }
}

public class Setting : Entity
{
    public required string Key { get; set; }
    public required string Value { get; set; }
}
