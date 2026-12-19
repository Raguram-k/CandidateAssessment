using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using Xunit;

namespace CandidateAssessment.Tests;

public class ScoringTests
{
    private static QuestionVersion Q(long correctId, params long[] others)
    {
        var v = new QuestionVersion { Text = "q" };
        v.Options.Add(new QuestionOption { Id = correctId, Label = "A", Text = "right", IsCorrect = true });
        foreach (var id in others) v.Options.Add(new QuestionOption { Id = id, Label = "B", Text = "wrong" });
        return v;
    }

    [Fact]
    public void Counts_only_correct_options()
    {
        var answers = new (QuestionVersion, long?)[]
        {
            (Q(1, 2, 3), 1),    // right
            (Q(4, 5, 6), 5),    // wrong
            (Q(7, 8, 9), null), // unanswered
        };

        Assert.Equal(1, Scoring.Score(answers));
    }
}
