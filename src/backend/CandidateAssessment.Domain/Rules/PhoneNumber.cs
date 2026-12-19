using System.Text.RegularExpressions;

namespace CandidateAssessment.Domain.Rules;

/// <summary>FR-1: a candidate phone number is 10 digits starting with 6, 7, 8 or 9.</summary>
public static partial class PhoneNumber
{
    [GeneratedRegex(@"^[6-9]\d{9}$")]
    private static partial Regex Pattern();

    /// <summary>Removes spaces and dashes so "98765 43210" and "98765-43210" are stored the same way.</summary>
    public static string Normalize(string? input) =>
        new((input ?? string.Empty).Where(c => !char.IsWhiteSpace(c) && c != '-').ToArray());

    public static bool IsValid(string? input) => Pattern().IsMatch(Normalize(input));
}
