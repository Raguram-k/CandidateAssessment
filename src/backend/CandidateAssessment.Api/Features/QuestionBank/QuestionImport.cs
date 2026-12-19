using ClosedXML.Excel;
using CandidateAssessment.Api.Common;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Api.Features.QuestionBank;

public record ImportError(int Row, string? Column, string Message);
public record ImportReport(string FileName, int RowCount, bool Valid, bool Committed, IReadOnlyList<ImportError> Errors, IReadOnlyList<string> SetsAffected);

/// <summary>
/// FR-29, FR-30: Excel import. Every row is checked first and errors are reported per row. Nothing is imported
/// unless the whole file is valid, and the import runs in one transaction.
/// </summary>
public static class QuestionImport
{
    private const long MaxBytes = 5 * 1024 * 1024;
    private const int MaxRows = 5000;
    private const string XlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    public static readonly string[] Columns =
        ["Section", "Language", "SetCode", "QuestionNo", "QuestionText", "OptionA", "OptionB", "OptionC", "OptionD", "Correct", "Status"];

    private sealed record Row(int RowNo, Section Section, Language? Language, string SetCode, int QuestionNo, string Text,
        List<(string Text, bool IsCorrect)> Options, SetStatus Status)
    {
        public (long, long?, string) SetKey => (Section.Id, Language?.Id, SetCode);
        public string SetLabel => $"{Section.Name}{(Language is null ? "" : $" · {Language.Name}")} / {SetCode}";
    }

    public static async Task<ImportReport> ImportAsync(IFormFile? file, [FromQuery] bool? commit, AppDbContext db, IAuditTrail audit, CancellationToken ct)
    {
        if (file is null || file.Length == 0) throw ApiException.BadRequest("Choose an Excel file to upload.");
        if (file.Length > MaxBytes) throw ApiException.BadRequest("The file is larger than 5 MB.");
        if (!file.FileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase)) throw ApiException.BadRequest("Upload an .xlsx file made from the template.");

        var sections = await db.Sections.ToListAsync(ct);
        var languages = await db.Languages.ToListAsync(ct);
        var errors = new List<ImportError>();
        var rows = new List<Row>();

        XLWorkbook book;
        try
        {
            await using var stream = file.OpenReadStream();
            var buffer = new MemoryStream();
            await stream.CopyToAsync(buffer, ct);
            buffer.Position = 0;
            book = new XLWorkbook(buffer);
        }
        catch (Exception) { throw ApiException.BadRequest("The file couldn’t be read as an Excel workbook."); }

        using (book)
        {
            var sheet = book.Worksheets.FirstOrDefault(w => w.Name.Equals("Questions", StringComparison.OrdinalIgnoreCase)) ?? book.Worksheet(1);
            var header = sheet.Row(1).CellsUsed().ToDictionary(c => c.GetString().Trim().Replace(" ", ""), c => c.Address.ColumnNumber, StringComparer.OrdinalIgnoreCase);
            var missing = Columns.Where(c => c != "Status" && !header.ContainsKey(c)).ToList();
            if (missing.Count > 0)
                return Report(file.FileName, 0, [new ImportError(1, null, $"Missing column(s): {string.Join(", ", missing)}. Use the template.")], [], false);

            var last = sheet.LastRowUsed()?.RowNumber() ?? 1;
            if (last - 1 > MaxRows) throw ApiException.BadRequest($"The file has more than {MaxRows} rows. Split it into smaller files.");

            for (var r = 2; r <= last; r++)
            {
                string Cell(string col) => header.TryGetValue(col, out var c) ? sheet.Cell(r, c).GetString().Trim() : "";
                if (Columns.All(c => Cell(c).Length == 0)) continue; // blank line
                var before = errors.Count;
                void Error(string? col, string msg) => errors.Add(new ImportError(r, col, msg));

                foreach (var col in new[] { "Section", "SetCode", "QuestionNo", "QuestionText", "OptionA", "OptionB", "OptionC", "OptionD", "Correct" })
                    if (Cell(col).Length == 0) Error(col, "This field is blank.");

                var section = sections.FirstOrDefault(s => s.Code.Equals(Cell("Section"), StringComparison.OrdinalIgnoreCase)
                                                        || s.Name.Equals(Cell("Section"), StringComparison.OrdinalIgnoreCase));
                if (section is null && Cell("Section").Length > 0) Error("Section", $"Unknown section “{Cell("Section")}”. Use TECH, SQL or APT.");

                Language? language = null;
                var langText = Cell("Language");
                if (section is { RequiresLanguage: true })
                {
                    language = languages.FirstOrDefault(l => l.Code.Equals(langText, StringComparison.OrdinalIgnoreCase) || l.Name.Equals(langText, StringComparison.OrdinalIgnoreCase));
                    if (language is null) Error("Language", langText.Length == 0 ? $"{section.Name} questions need a language." : $"Unknown language “{langText}”.");
                }
                else if (section is not null && langText.Length > 0)
                {
                    Error("Language", $"{section.Name} questions don’t have a language. Leave it blank.");
                }

                var setCode = Cell("SetCode").ToUpperInvariant();
                if (setCode.Length > 20) Error("SetCode", "Set code is longer than 20 characters.");
                if (!int.TryParse(Cell("QuestionNo"), out var qno) || qno < 1) { if (Cell("QuestionNo").Length > 0) Error("QuestionNo", "Question number must be a whole number of 1 or more."); }

                var correct = Cell("Correct").ToUpperInvariant().Replace(" ", "");
                var marks = correct.Split(',', ';', '/').Where(x => x.Length > 0).ToList();
                if (correct.Length > 0 && (marks.Count != 1 || !QuestionBankEndpoints.Labels.Contains(marks[0])))
                    Error("Correct", marks.Count > 1 ? $"Exactly one option must be marked correct (found {marks.Count})." : "Correct must be A, B, C or D.");

                var options = QuestionBankEndpoints.Labels.Select(l => (Text: Cell($"Option{l}"), IsCorrect: marks.Count == 1 && marks[0] == l)).ToList();
                var texts = options.Select(o => o.Text.ToLowerInvariant()).Where(t => t.Length > 0).ToList();
                for (var i = 0; i < 4; i++)
                    for (var j = 0; j < i; j++)
                        if (options[i].Text.Length > 0 && options[i].Text.Equals(options[j].Text, StringComparison.OrdinalIgnoreCase))
                            Error($"Option{QuestionBankEndpoints.Labels[i]}", $"Option {QuestionBankEndpoints.Labels[i]} duplicates option {QuestionBankEndpoints.Labels[j]}.");
                if (options.Any(o => o.Text.Length > 2000)) Error(null, "An option is longer than 2,000 characters.");

                var statusText = Cell("Status");
                var status = SetStatus.Active;
                if (statusText.Length > 0 && !Enum.TryParse(statusText, true, out status)) Error("Status", "Status must be Active or Retired.");

                if (errors.Count == before && section is not null)
                    rows.Add(new Row(r, section, language, setCode, qno, sheet.Cell(r, header["QuestionText"]).GetString().Trim(), options, status));
            }
        }

        // Rules across rows and against the database.
        var existingSets = await db.QuestionSets.AsNoTracking().ToListAsync(ct);
        foreach (var group in rows.GroupBy(r => r.SetCode))
        {
            // FR-30: a set code belongs to one section and language.
            var keys = group.Select(r => r.SetKey).Distinct().ToList();
            var inDb = existingSets.Where(s => s.SetCode == group.Key).ToList();
            foreach (var r in group)
            {
                if (keys.Count > 1)
                    errors.Add(new ImportError(r.RowNo, "SetCode", $"Set code {r.SetCode} is used for more than one section or language in this file."));
                else if (inDb.Count > 0 && !inDb.Any(s => s.SectionId == r.Section.Id && s.LanguageId == r.Language?.Id))
                    errors.Add(new ImportError(r.RowNo, "SetCode", $"Set code {r.SetCode} already belongs to another section or language."));
            }
        }
        foreach (var set in rows.GroupBy(r => r.SetKey))
        {
            if (set.Select(r => r.Status).Distinct().Count() > 1)
                foreach (var r in set) errors.Add(new ImportError(r.RowNo, "Status", $"Rows for set {r.SetCode} have different statuses."));
            foreach (var dup in set.GroupBy(r => r.QuestionNo).Where(g => g.Count() > 1).SelectMany(g => g.Skip(1)))
                errors.Add(new ImportError(dup.RowNo, "QuestionNo", $"Question number {dup.QuestionNo} appears more than once for set {dup.SetCode}."));

            var existing = existingSets.FirstOrDefault(s => s.SectionId == set.Key.Item1 && s.LanguageId == set.Key.Item2 && s.SetCode == set.Key.Item3);
            if (existing is null) continue;
            var used = await db.Questions.Where(q => q.QuestionSetId == existing.Id).Select(q => q.QuestionNo).ToListAsync(ct);
            foreach (var r in set.Where(r => used.Contains(r.QuestionNo)))
                errors.Add(new ImportError(r.RowNo, "QuestionNo", $"Question number {r.QuestionNo} is already used in set {r.SetCode}."));
        }

        var rowCount = rows.Count + errors.Select(e => e.Row).Distinct().Count(row => rows.All(r => r.RowNo != row));
        var setsAffected = rows.Select(r => r.SetLabel).Distinct().ToList();
        errors = errors.OrderBy(e => e.Row).ToList();
        if (rowCount == 0 && errors.Count == 0) errors.Add(new ImportError(2, null, "The file has no question rows."));

        if (commit != true || errors.Count > 0)
        {
            if (commit == true) throw ApiException.BadRequest("The file has errors. Nothing was imported.");
            return Report(file.FileName, rowCount, errors, setsAffected, false);
        }

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var created = new List<Question>();
        foreach (var set in rows.GroupBy(r => r.SetKey))
        {
            var target = await db.QuestionSets.FirstOrDefaultAsync(s => s.SectionId == set.Key.Item1 && s.LanguageId == set.Key.Item2 && s.SetCode == set.Key.Item3, ct);
            if (target is null)
            {
                target = new QuestionSet { SectionId = set.Key.Item1, LanguageId = set.Key.Item2, SetCode = set.Key.Item3, Status = set.First().Status };
                db.QuestionSets.Add(target);
            }
            foreach (var r in set)
            {
                var q = new Question { QuestionNo = r.QuestionNo, Versions = [QuestionBankEndpoints.NewVersion(1, r.Text, r.Options)] };
                target.Questions.Add(q);
                created.Add(q);
            }
        }
        await db.SaveChangesAsync(ct);
        foreach (var q in created) q.CurrentVersionId = q.Versions[0].Id;
        audit.Record("ImportQuestions", "QuestionImport", file.FileName, null, new { Rows = created.Count, Sets = setsAffected });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return Report(file.FileName, rowCount, [], setsAffected, true);
    }

    private static ImportReport Report(string name, int rows, List<ImportError> errors, List<string> sets, bool committed) =>
        new(name, rows, errors.Count == 0, committed, errors, sets);

    /// <summary>The downloadable template (FR-29).</summary>
    public static IResult Template()
    {
        using var book = new XLWorkbook();
        var sheet = book.AddWorksheet("Questions");
        for (var i = 0; i < Columns.Length; i++) sheet.Cell(1, i + 1).Value = Columns[i];
        object[][] samples =
        [
            ["SQL", "", "S2", 1, "Which clause filters groups after aggregation?", "WHERE", "HAVING", "GROUP BY", "ORDER BY", "B", "Active"],
            ["TECH", "JAVA", "TJ2", 1, "What does this print?\n```\nSystem.out.println(10 / 4);\n```", "2.5", "2", "3", "2.0", "B", "Active"],
        ];
        for (var r = 0; r < samples.Length; r++)
            for (var c = 0; c < samples[r].Length; c++)
                sheet.Cell(r + 2, c + 1).Value = XLCellValue.FromObject(samples[r][c]);
        var head = sheet.Range(1, 1, 1, Columns.Length);
        head.Style.Font.Bold = true;
        head.Style.Fill.BackgroundColor = XLColor.FromHtml("#E6EEFA");
        sheet.Column(5).Width = 60;
        sheet.Column(5).Style.Alignment.WrapText = true;
        sheet.Columns(6, 9).Width = 18;
        sheet.SheetView.FreezeRows(1);

        var help = book.AddWorksheet("Instructions");
        string[] lines =
        [
            "One row per question. Delete the sample rows before importing.",
            "Section: TECH, SQL or APT (or Technical, SQL, Aptitude).",
            "Language: JAVA, PY, JS, C or CPP. Only for TECH; leave blank for SQL and APT.",
            "SetCode: the set's display code, e.g. TJ2. A set code belongs to one section and language.",
            "QuestionNo: unique within the set.",
            "QuestionText: line breaks are kept. Put code between lines of three backticks (```).",
            "OptionA to OptionD: four different answers.",
            "Correct: the letter of the one correct option (A, B, C or D).",
            "Status: Active or Retired (applies to a new set; blank means Active).",
            "Nothing is imported unless every row passes these checks.",
        ];
        for (var i = 0; i < lines.Length; i++) help.Cell(i + 1, 1).Value = lines[i];
        help.Column(1).Width = 100;

        var ms = new MemoryStream();
        book.SaveAs(ms);
        return Results.File(ms.ToArray(), XlsxType, "question-import-template.xlsx");
    }
}
