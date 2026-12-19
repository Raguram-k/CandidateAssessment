using System.Text.Json;
using System.Text.Json.Serialization;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Infrastructure.Persistence;

namespace CandidateAssessment.Infrastructure.Auditing;

/// <summary>The staff member making the current request, if any. Implemented by the API from the sign-in cookie.</summary>
public interface ICurrentActor
{
    long? StaffUserId { get; }
}

/// <summary>
/// FR-37: every staff action that changes data writes an audit row with who, what, when and the
/// before and after values. Rows are added to the same <see cref="AppDbContext"/>, so they are saved
/// in the same transaction as the change itself.
/// </summary>
public interface IAuditTrail
{
    void Record(string action, string entityName, object? entityId, object? before = null, object? after = null);
}

public sealed class AuditTrail(AppDbContext db, ICurrentActor actor, TimeProvider clock) : IAuditTrail
{
    private static readonly JsonSerializerOptions Json = new()
    {
        Converters = { new JsonStringEnumConverter() },
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public void Record(string action, string entityName, object? entityId, object? before = null, object? after = null)
    {
        db.AuditLogs.Add(new AuditLog
        {
            ActorId = actor.StaffUserId,
            Action = action,
            EntityName = entityName,
            EntityId = entityId?.ToString(),
            BeforeJson = before is null ? null : JsonSerializer.Serialize(before, Json),
            AfterJson = after is null ? null : JsonSerializer.Serialize(after, Json),
            CreatedAt = clock.GetUtcNow().UtcDateTime,
        });
    }
}
