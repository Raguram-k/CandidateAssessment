using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace CandidateAssessment.Infrastructure.Persistence;

/// <summary>
/// All timestamps are stored in UTC (design doc, Data model). SQL Server's datetime2 has no time zone, so values
/// read back are marked as UTC here; otherwise they would be sent to browsers without the trailing "Z".
/// </summary>
internal sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
    v => v.Kind == DateTimeKind.Local ? v.ToUniversalTime() : v,
    v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
