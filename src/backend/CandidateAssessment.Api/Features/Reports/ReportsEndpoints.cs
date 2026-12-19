using ClosedXML.Excel;
using CandidateAssessment.Api.Common;
using CandidateAssessment.Api.Features.Attempts;
using CandidateAssessment.Api.Features.Candidates;
using CandidateAssessment.Domain;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Api.Features.Reports;

public record WeekCount(DateOnly WeekStart, int Count);
public record SectionAverage(string Section, double Average, int MaxScore, int Attempts);
public record SetAverage(string SetCode, string Section, double Average, int MaxScore, int Attempts);
public record StageCount(string Stage, int Count);
public record DashboardDto(IReadOnlyList<WeekCount> CandidatesPerWeek, IReadOnlyList<SectionAverage> AverageBySection,
    IReadOnlyList<SetAverage> AverageBySet, IReadOnlyList<StageCount> PassThrough, IReadOnlyDictionary<AttemptStatus, int> StatusCounts);

/// <summary>FR-34 to FR-36: results report (JSON or .xlsx), candidate report and dashboard.</summary>
public static class ReportsEndpoints
{
    private const string XlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    public static void MapReports(this RouteGroupBuilder staff)
    {
        var g = staff.MapGroup("").RequireAuthorization(Common.Auth.AdminPolicy);
        g.MapGet("/reports/results", ResultsAsync);
        g.MapGet("/reports/dashboard", DashboardAsync);
        g.MapGet("/attempts/{id:long}/report.pdf", CandidateReportAsync);
    }

    /// <summary>One row per attempt, filterable as in FR-21. The Accept header chooses JSON or Excel.</summary>
    private static async Task<IResult> ResultsAsync([AsParameters] CandidateFilters f, HttpContext http, AppDbContext db,
        IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var rows = await CandidatesEndpoints.SearchAsync(db, f, options.Value.TabSwitchFlagThreshold, ct);
        if (!http.Request.Headers.Accept.ToString().Contains(XlsxType, StringComparison.OrdinalIgnoreCase))
            return Results.Ok(rows);

        using var book = new XLWorkbook();
        var sheet = book.AddWorksheet("Results");
        string[] headers = ["Candidate", "Phone", "Email", "Attempt", "Registered (UTC)", "Status", "Technical", "Technical max", "Language",
            "SQL", "SQL max", "Aptitude", "Aptitude max", "Total", "Flagged", "Resumes", "Round 1", "Round 2", "Round 3"];
        for (var i = 0; i < headers.Length; i++) sheet.Cell(1, i + 1).Value = headers[i];

        var r = 2;
        foreach (var row in rows)
        {
            XLCellValue Score(string code) => row.Scores.TryGetValue(code, out var s) ? s.Score : Blank.Value;
            XLCellValue Max(string code) => row.Scores.TryGetValue(code, out var s) ? s.MaxScore : Blank.Value;
            XLCellValue[] values =
            [
                row.Name, row.Phone, row.Email ?? "", row.AttemptNo, row.RegisteredAt, row.Status.ToString(),
                Score("TECH"), Max("TECH"), row.Scores.TryGetValue("TECH", out var t) ? t.LanguageName ?? "" : "",
                Score("SQL"), Max("SQL"), Score("APT"), Max("APT"),
                row.Scores.Count == 0 ? Blank.Value : row.Scores.Values.Sum(s => s.Score),
                row.Flagged ? "Yes" : "", row.ResumeCount,
                row.RoundOutcomes[0]?.ToString() ?? "", row.RoundOutcomes[1]?.ToString() ?? "", row.RoundOutcomes[2]?.ToString() ?? "",
            ];
            for (var c = 0; c < values.Length; c++) sheet.Cell(r, c + 1).Value = values[c];
            r++;
        }
        sheet.Column(5).Style.DateFormat.Format = "yyyy-mm-dd hh:mm";
        sheet.Column(2).Style.NumberFormat.Format = "@";
        var table = sheet.Range(1, 1, Math.Max(1, r - 1), headers.Length).CreateTable("Results");
        table.ShowAutoFilter = true;
        sheet.Columns().AdjustToContents(1, Math.Min(r, 200));
        sheet.SheetView.FreezeRows(1);

        var ms = new MemoryStream();
        book.SaveAs(ms);
        var stamp = clock.GetUtcNow().UtcDateTime.ToString("yyyy-MM-dd");
        return Results.File(ms.ToArray(), XlsxType, $"results-{stamp}.xlsx");
    }

    /// <summary>FR-35: one-page PDF for an attempt.</summary>
    private static async Task<IResult> CandidateReportAsync(long id, HttpContext http, AppDbContext db, IOptions<AssessmentOptions> options,
        IConfiguration config, TimeProvider clock, CancellationToken ct)
    {
        var detail = await AttemptsEndpoints.DetailAsync(id, http, db, options, clock, ct);
        var zoneId = config["Reports:TimeZone"] ?? "Asia/Kolkata";
        var zone = TimeZoneInfo.TryFindSystemTimeZoneById(zoneId, out var z) ? z : TimeZoneInfo.Utc;
        var pdf = CandidateReport.Render(detail, zone, clock.GetUtcNow().UtcDateTime, options.Value.TabSwitchFlagThreshold);
        var safeName = new string(detail.Candidate.Name.Where(char.IsLetterOrDigit).ToArray());
        return Results.File(pdf, "application/pdf", $"candidate-report-{safeName}-attempt{detail.AttemptNo}.pdf");
    }

    /// <summary>FR-36: candidates per week, averages per section and set, and pass-through by round.</summary>
    private static async Task<DashboardDto> DashboardAsync(AppDbContext db, TimeProvider clock, CancellationToken ct)
    {
        var since = clock.GetUtcNow().UtcDateTime.Date.AddDays(-7 * 12);
        var registered = await db.Candidates.AsNoTracking().Where(c => c.CreatedAt >= since).Select(c => c.CreatedAt).ToListAsync(ct);
        var perWeek = registered.GroupBy(d => DateOnly.FromDateTime(d.Date.AddDays(-(((int)d.DayOfWeek + 6) % 7))))
            .OrderBy(g => g.Key).Select(g => new WeekCount(g.Key, g.Count())).ToList();

        var closed = await db.AttemptSections.AsNoTracking().Where(s => s.Status == AttemptSectionStatus.Closed)
            .Select(s => new { s.SectionId, Section = s.Section!.Name, s.QuestionSetId, s.Score, s.MaxScore }).ToListAsync(ct);
        var sections = await db.Sections.AsNoTracking().OrderBy(s => s.Id).ToListAsync(ct);
        var sets = await db.QuestionSets.AsNoTracking().Include(s => s.Section).Include(s => s.Language).ToDictionaryAsync(s => s.Id, ct);

        var bySection = sections.Select(s =>
        {
            var xs = closed.Where(c => c.SectionId == s.Id).ToList();
            return new SectionAverage(s.Name, xs.Count == 0 ? 0 : xs.Average(x => x.Score ?? 0), xs.Count == 0 ? 0 : xs.Max(x => x.MaxScore), xs.Count);
        }).ToList();
        var bySet = closed.GroupBy(c => c.QuestionSetId).Select(g =>
        {
            var set = sets[g.Key];
            var label = set.Section!.Name + (set.Language is null ? "" : $" · {set.Language.Name}");
            return new SetAverage(set.SetCode, label, g.Average(x => x.Score ?? 0), g.Max(x => x.MaxScore), g.Count());
        }).OrderBy(s => s.Section).ThenBy(s => s.SetCode).ToList();

        var statusCounts = await db.Attempts.AsNoTracking().GroupBy(a => a.Status)
            .Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
        var proceeds = await db.InterviewFeedbacks.AsNoTracking().Where(f => f.Outcome == FeedbackOutcome.Proceed)
            .GroupBy(f => f.RoundNo).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);

        return new DashboardDto(perWeek, bySection, bySet,
        [
            new("Registered", statusCounts.Values.Sum()),
            new("Completed test", statusCounts.GetValueOrDefault(AttemptStatus.Completed)),
            new("Passed round 1", proceeds.GetValueOrDefault(1)),
            new("Passed round 2", proceeds.GetValueOrDefault(2)),
            new("Passed round 3", proceeds.GetValueOrDefault(3)),
        ], statusCounts);
    }
}
