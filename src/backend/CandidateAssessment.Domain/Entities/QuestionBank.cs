namespace CandidateAssessment.Domain.Entities;

/// <summary>Reference data: TECH, SQL, APT.</summary>
public class Section : Entity
{
    public required string Code { get; set; }
    public required string Name { get; set; }
    public int TimeLimitSeconds { get; set; } = 20 * 60;
    public bool RequiresLanguage { get; set; }
}

/// <summary>Reference data for the Technical section: JAVA, PY, JS, C, CPP.</summary>
public class Language : Entity
{
    public required string Code { get; set; }
    public required string Name { get; set; }
}

public class QuestionSet : Entity
{
    public long SectionId { get; set; }
    public Section? Section { get; set; }
    public long? LanguageId { get; set; }
    public Language? Language { get; set; }
    public required string SetCode { get; set; }
    public SetStatus Status { get; set; } = SetStatus.Active;
    public List<Question> Questions { get; set; } = [];
}

public class Question : Entity
{
    public long QuestionSetId { get; set; }
    public int QuestionNo { get; set; }
    public long? CurrentVersionId { get; set; }
    public List<QuestionVersion> Versions { get; set; } = [];
}

/// <summary>Never updated once answered; edits create a new version.</summary>
public class QuestionVersion : Entity
{
    public long QuestionId { get; set; }
    public int VersionNo { get; set; }
    public required string Text { get; set; }
    public List<QuestionOption> Options { get; set; } = [];
}

public class QuestionOption : Entity
{
    public long QuestionVersionId { get; set; }
    /// <summary>A, B, C or D as authored. Display order is shuffled per candidate.</summary>
    public required string Label { get; set; }
    public required string Text { get; set; }
    /// <summary>Exactly one per version. Never sent to the candidate API.</summary>
    public bool IsCorrect { get; set; }
}
