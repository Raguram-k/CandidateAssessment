using CandidateAssessment.Domain.Entities;

namespace CandidateAssessment.Infrastructure.Persistence;

/// <summary>Rows every database starts with. Changing these needs a new migration.</summary>
internal static class ReferenceData
{
    private static readonly DateTime Seeded = new(2026, 12, 19, 0, 0, 0, DateTimeKind.Utc);

    public static Section[] Sections =>
    [
        new() { Id = 1, Code = "TECH", Name = "Technical", RequiresLanguage = true, CreatedAt = Seeded },
        new() { Id = 2, Code = "SQL", Name = "SQL", CreatedAt = Seeded },
        new() { Id = 3, Code = "APT", Name = "Aptitude", CreatedAt = Seeded },
    ];

    public static Language[] Languages =>
    [
        new() { Id = 1, Code = "JAVA", Name = "Java", CreatedAt = Seeded },
        new() { Id = 2, Code = "PY", Name = "Python", CreatedAt = Seeded },
        new() { Id = 3, Code = "JS", Name = "JavaScript", CreatedAt = Seeded },
        new() { Id = 4, Code = "C", Name = "C", CreatedAt = Seeded },
        new() { Id = 5, Code = "CPP", Name = "C++", CreatedAt = Seeded },
    ];
}
