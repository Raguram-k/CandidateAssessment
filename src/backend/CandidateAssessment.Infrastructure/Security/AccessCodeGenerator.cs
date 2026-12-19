using System.Security.Cryptography;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Infrastructure.Security;

public interface IAccessCodeGenerator
{
    string Generate();
}

/// <summary>
/// FR-2: random access code, default 8 characters, without characters that are easy to confuse
/// (0/O, 1/I/L, 5/S, 2/Z, 8/B). Codes are shown once and stored only as a hash.
/// </summary>
public sealed class AccessCodeGenerator(IOptions<AssessmentOptions> options) : IAccessCodeGenerator
{
    internal const string Alphabet = "ACDEFGHJKMNPQRTUVWXY34679";

    public string Generate() =>
        RandomNumberGenerator.GetString(Alphabet, options.Value.AccessCodeLength);

    /// <summary>Candidates may type the code in lower case or with spaces.</summary>
    public static string Normalize(string? code) =>
        new((code ?? string.Empty).Where(c => !char.IsWhiteSpace(c) && c != '-').Select(char.ToUpperInvariant).ToArray());
}
