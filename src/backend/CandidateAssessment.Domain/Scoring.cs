using CandidateAssessment.Domain.Entities;

namespace CandidateAssessment.Domain;

public static class Scoring
{
    /// <summary>Score = number of answered questions whose chosen option is the correct one. No negative marking.</summary>
    public static int Score(IEnumerable<(QuestionVersion Version, long? ChosenOptionId)> answers) =>
        answers.Count(a => a.ChosenOptionId is long id
                           && a.Version.Options.Any(o => o.Id == id && o.IsCorrect));
}
