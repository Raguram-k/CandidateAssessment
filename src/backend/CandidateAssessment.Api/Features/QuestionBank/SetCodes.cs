using System.Text.RegularExpressions;

namespace CandidateAssessment.Api.Features.QuestionBank;

/// <summary>
/// Set and question codes are made by the app, never typed: a prefix for the section or language, then
/// "S" and the set number (Java set 1 is JS1), and for a question "Q" and its number (JS1Q1).
/// </summary>
public static partial class SetCodes
{
    /// <summary>Prefix per language code (Technical) or section code (SQL, Aptitude). Keep in step with setCodes.ts.</summary>
    private static readonly Dictionary<string, string> Prefixes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["JAVA"] = "J", ["PY"] = "P", ["JS"] = "JSC", ["C"] = "C", ["CPP"] = "CPP",
        ["SQL"] = "SQL", ["APT"] = "APT",
    };

    public static string Prefix(string sectionCode, string? languageCode) =>
        Prefixes.TryGetValue(languageCode ?? sectionCode, out var p) ? p : (languageCode ?? sectionCode).ToUpperInvariant();

    public static string For(string sectionCode, string? languageCode, int setNo) => $"{Prefix(sectionCode, languageCode)}S{setNo}";

    public static string Question(string setCode, int questionNo) => $"{setCode}Q{questionNo}";

    /// <summary>The next unused set number for a prefix, given the codes already in use.</summary>
    public static int NextNumber(string prefix, IEnumerable<string> existingCodes) =>
        existingCodes.Select(c => Number().Match(c)).Where(m => m.Success && m.Groups[1].Value.Equals(prefix, StringComparison.OrdinalIgnoreCase))
            .Select(m => int.Parse(m.Groups[2].Value)).DefaultIfEmpty(0).Max() + 1;

    [GeneratedRegex(@"^([A-Z]+)S(\d+)$", RegexOptions.IgnoreCase)]
    private static partial Regex Number();
}
