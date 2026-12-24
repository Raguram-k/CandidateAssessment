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

    /// <summary>The template's columns, in order. Headers are matched loosely (case, spaces and brackets ignored).</summary>
    public static readonly string[] Columns =
        ["Question type", "Language (if technical)", "Set no", "Question no", "Question", "Option1", "Option2", "Option3", "Option4", "Answer"];

    /// <summary>Each field and the header spellings accepted for it. The older template's names still work.</summary>
    private static readonly (string Field, string[] Headers)[] Fields =
    [
        ("Section", ["questiontype", "section", "type"]),
        ("Language", ["languageiftechnical", "language"]),
        ("SetNo", ["setno", "setnumber", "set"]),
        ("SetCode", ["setcode"]),
        ("QuestionNo", ["questionno", "questionnumber", "qno"]),
        ("Text", ["question", "questiontext"]),
        ("Option1", ["option1", "optiona"]),
        ("Option2", ["option2", "optionb"]),
        ("Option3", ["option3", "optionc"]),
        ("Option4", ["option4", "optiond"]),
        ("Answer", ["answer", "correct"]),
        ("Status", ["status"]),
    ];

    /// <summary>Column names as the error report shows them.</summary>
    private static readonly Dictionary<string, string> Display = new()
    {
        ["Section"] = "Question type", ["Language"] = "Language", ["SetNo"] = "Set no", ["SetCode"] = "Set code",
        ["QuestionNo"] = "Question no", ["Text"] = "Question", ["Option1"] = "Option1", ["Option2"] = "Option2",
        ["Option3"] = "Option3", ["Option4"] = "Option4", ["Answer"] = "Answer", ["Status"] = "Status",
    };

    private static readonly Dictionary<string, string> SectionAliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["technical"] = "TECH", ["tech"] = "TECH", ["techical"] = "TECH", ["technicals"] = "TECH",
        ["sql"] = "SQL", ["aptitude"] = "APT", ["apt"] = "APT", ["aptitute"] = "APT",
    };

    private static readonly Dictionary<string, string> LanguageAliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["java"] = "JAVA", ["python"] = "PY", ["py"] = "PY", ["c"] = "C", ["cpp"] = "CPP", ["c++"] = "CPP",
        ["jscript"] = "JS", ["javascript"] = "JS", ["js"] = "JS", ["java script"] = "JS",
    };

    private static string Key(string header) => new(header.Where(char.IsLetterOrDigit).Select(char.ToLowerInvariant).ToArray());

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
            var headers = sheet.Row(1).CellsUsed().Select(c => (Key: Key(c.GetString()), Col: c.Address.ColumnNumber)).ToList();
            var column = new Dictionary<string, int>();
            foreach (var (field, names) in Fields)
            {
                var hit = names.Select(n => headers.FirstOrDefault(h => h.Key == n)).FirstOrDefault(h => h.Col > 0);
                if (hit.Col > 0) column[field] = hit.Col;
            }
            var missing = new[] { "Section", "QuestionNo", "Text", "Option1", "Option2", "Option3", "Option4", "Answer" }
                .Where(f => !column.ContainsKey(f)).Select(f => Display[f]).ToList();
            if (!column.ContainsKey("SetNo") && !column.ContainsKey("SetCode")) missing.Insert(Math.Min(1, missing.Count), "Set no");
            if (missing.Count > 0)
                return Report(file.FileName, 0, [new ImportError(1, null, $"Missing column(s): {string.Join(", ", missing)}. Use the template.")], [], false);

            var last = sheet.LastRowUsed()?.RowNumber() ?? 1;
            if (last - 1 > MaxRows) throw ApiException.BadRequest($"The file has more than {MaxRows} rows. Split it into smaller files.");

            for (var r = 2; r <= last; r++)
            {
                string Cell(string field) => column.TryGetValue(field, out var c) ? sheet.Cell(r, c).GetString().Trim() : "";
                if (Fields.All(f => Cell(f.Field).Length == 0)) continue; // blank line
                var before = errors.Count;
                void Error(string? field, string msg) => errors.Add(new ImportError(r, field is null ? null : Display[field], msg));

                foreach (var f in new[] { "Section", "QuestionNo", "Text", "Option1", "Option2", "Option3", "Option4", "Answer" })
                    if (Cell(f).Length == 0) Error(f, "This field is blank.");

                var typeText = Cell("Section");
                var sectionCode = SectionAliases.TryGetValue(typeText, out var sc) ? sc : typeText;
                var section = sections.FirstOrDefault(s => s.Code.Equals(sectionCode, StringComparison.OrdinalIgnoreCase)
                                                        || s.Name.Equals(sectionCode, StringComparison.OrdinalIgnoreCase));
                if (section is null && typeText.Length > 0) Error("Section", $"Unknown question type “{typeText}”. Use technical, sql or aptitude.");

                Language? language = null;
                var langText = Cell("Language");
                if (section is { RequiresLanguage: true })
                {
                    var langCode = LanguageAliases.TryGetValue(langText, out var lc) ? lc : langText;
                    language = languages.FirstOrDefault(l => l.Code.Equals(langCode, StringComparison.OrdinalIgnoreCase) || l.Name.Equals(langCode, StringComparison.OrdinalIgnoreCase));
                    if (language is null)
                        Error("Language", langText.Length == 0 ? $"{section.Name} questions need a language (c, cpp, jscript, java or python)."
                            : $"Unknown language “{langText}”. Use c, cpp, jscript, java or python.");
                }
                else if (section is not null && langText.Length > 0)
                {
                    Error("Language", $"{section.Name} questions don’t have a language. Leave it blank.");
                }

                // The set code is made from the set number (java + set 1 = JS1). An older file may still give a code.
                var setCode = "";
                var setNoText = Cell("SetNo");
                if (setNoText.Length > 0)
                {
                    if (!int.TryParse(setNoText, out var setNo) || setNo < 1 || setNo > 9999) Error("SetNo", "Set no must be a whole number of 1 or more.");
                    else if (section is not null && (language is not null || !section.RequiresLanguage))
                        setCode = SetCodes.For(section.Code, language?.Code, setNo);
                }
                else if (Cell("SetCode").Length > 0)
                {
                    setCode = Cell("SetCode").ToUpperInvariant();
                    if (setCode.Length > 20) Error("SetCode", "Set code is longer than 20 characters.");
                }
                else Error(column.ContainsKey("SetNo") ? "SetNo" : "SetCode", "This field is blank.");

                if (!int.TryParse(Cell("QuestionNo"), out var qno) || qno < 1) { if (Cell("QuestionNo").Length > 0) Error("QuestionNo", "Question no must be a whole number of 1 or more."); }

                string[] optionFields = ["Option1", "Option2", "Option3", "Option4"];
                var texts = optionFields.Select(Cell).ToArray();
                var answer = Cell("Answer");
                var correctIndex = AnswerIndex(answer, texts);
                if (answer.Length > 0 && correctIndex < 0)
                    Error("Answer", "Answer must be a, b, c or d (or 1 to 4, or the exact text of one option).");

                var options = texts.Select((t, i) => (Text: t, IsCorrect: i == correctIndex)).ToList();
                for (var i = 0; i < 4; i++)
                    for (var j = 0; j < i; j++)
                        if (options[i].Text.Length > 0 && options[i].Text.Equals(options[j].Text, StringComparison.OrdinalIgnoreCase))
                            Error(optionFields[i], $"Option{i + 1} duplicates option{j + 1}.");
                if (options.Any(o => o.Text.Length > 2000)) Error(null, "An option is longer than 2,000 characters.");

                var statusText = Cell("Status");
                var status = SetStatus.Active;
                if (statusText.Length > 0 && !Enum.TryParse(statusText, true, out status)) Error("Status", "Status must be Active or Retired.");

                if (errors.Count == before && section is not null)
                    rows.Add(new Row(r, section, language, setCode, qno, sheet.Cell(r, column["Text"]).GetString().Trim(), options, status));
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
                    errors.Add(new ImportError(r.RowNo, "Set no", $"Set {r.SetCode} is used for more than one question type or language in this file."));
                else if (inDb.Count > 0 && !inDb.Any(s => s.SectionId == r.Section.Id && s.LanguageId == r.Language?.Id))
                    errors.Add(new ImportError(r.RowNo, "Set no", $"Set code {r.SetCode} already belongs to another section or language."));
            }
        }
        foreach (var set in rows.GroupBy(r => r.SetKey))
        {
            if (set.Select(r => r.Status).Distinct().Count() > 1)
                foreach (var r in set) errors.Add(new ImportError(r.RowNo, "Status", $"Rows for set {r.SetCode} have different statuses."));
            foreach (var dup in set.GroupBy(r => r.QuestionNo).Where(g => g.Count() > 1).SelectMany(g => g.Skip(1)))
                errors.Add(new ImportError(dup.RowNo, "Question no", $"Question {SetCodes.Question(dup.SetCode, dup.QuestionNo)} appears more than once in this file."));

            var existing = existingSets.FirstOrDefault(s => s.SectionId == set.Key.Item1 && s.LanguageId == set.Key.Item2 && s.SetCode == set.Key.Item3);
            if (existing is null) continue;
            var used = await db.Questions.Where(q => q.QuestionSetId == existing.Id).Select(q => q.QuestionNo).ToListAsync(ct);
            foreach (var r in set.Where(r => used.Contains(r.QuestionNo)))
                errors.Add(new ImportError(r.RowNo, "Question no", $"Question {SetCodes.Question(r.SetCode, r.QuestionNo)} already exists. Use the next free question no."));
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

    /// <summary>
    /// Which option is correct: a letter (a–d), a number (1–4), "option3", or the exact text of one option.
    /// A letter or number wins over text, so options that are themselves "a".."d" still read as letters. -1 if none.
    /// </summary>
    private static int AnswerIndex(string answer, string[] options)
    {
        var a = Key(answer);
        if (a.Length == 0) return -1;
        if (a.StartsWith("option")) a = a["option".Length..];
        if (a.Length == 1 && a[0] is >= 'a' and <= 'd') return a[0] - 'a';
        if (a.Length == 1 && a[0] is >= '1' and <= '4') return a[0] - '1';
        var byText = options.Select((t, i) => (t, i)).Where(x => x.t.Length > 0 && x.t.Equals(answer.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        return byText.Count == 1 ? byText[0].i : -1;
    }

    /// <summary>The downloadable template (FR-29).</summary>
    public static IResult Template()
    {
        using var book = new XLWorkbook();
        var sheet = book.AddWorksheet("Questions");
        for (var i = 0; i < Columns.Length; i++) sheet.Cell(1, i + 1).Value = Columns[i];
        object[][] samples =
        [
            ["technical", "java", 1, 1, "What does this print?\n```\nSystem.out.println(10 / 4);\n```", "2.5", "2", "3", "2.0", "b"],
            ["aptitude", "", 1, 1, "A train covers 60 km in 45 minutes. What is its speed in km/h?", "75", "80", "90", "45", "b"],
            ["sql", "", 1, 1, "Which clause filters groups after aggregation?", "WHERE", "HAVING", "GROUP BY", "ORDER BY", "b"],
        ];
        for (var r = 0; r < samples.Length; r++)
            for (var c = 0; c < samples[r].Length; c++)
                sheet.Cell(r + 2, c + 1).Value = XLCellValue.FromObject(samples[r][c]);
        var head = sheet.Range(1, 1, 1, Columns.Length);
        head.Style.Font.Bold = true;
        head.Style.Fill.BackgroundColor = XLColor.FromHtml("#E6EEFA");
        sheet.Column(1).Width = 16;
        sheet.Column(2).Width = 24;
        sheet.Columns(3, 4).Width = 12;
        sheet.Column(5).Width = 60;
        sheet.Column(5).Style.Alignment.WrapText = true;
        sheet.Columns(6, 9).Width = 18;
        sheet.Column(10).Width = 10;
        sheet.SheetView.FreezeRows(1);

        var help = book.AddWorksheet("Instructions");
        string[] lines =
        [
            "One row per question. Delete the sample rows before importing.",
            "Question type: technical, aptitude or sql.",
            "Language (if technical): c, cpp, jscript, java or python. Leave blank for aptitude and sql.",
            "Set no: 1, 2, 3 … The app makes the set code from it: java set 1 is JS1, python set 2 is PS2.",
            "   Codes: java J, python P, jscript JSC, c C, cpp CPP, sql SQL, aptitude APT, followed by S and the set no.",
            "   A set that already exists gets the new questions added; otherwise a new set is created.",
            "Question no: unique within the set. Each question gets a code such as JS1Q1 (set JS1, question 1).",
            "Question: line breaks are kept. Put code between lines of three backticks (```).",
            "Option1 to Option4: four different answers.",
            "Answer: the correct option as a, b, c or d (1 to 4, or the exact option text, also work).",
            "Nothing is imported unless every row passes these checks.",
        ];
        for (var i = 0; i < lines.Length; i++) help.Cell(i + 1, 1).Value = lines[i];
        help.Column(1).Width = 110;

        var ms = new MemoryStream();
        book.SaveAs(ms);
        return Results.File(ms.ToArray(), XlsxType, "question-import-template.xlsx");
    }
}
