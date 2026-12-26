using CandidateAssessment.Api.Features.Attempts;
using CandidateAssessment.Domain;
using MigraDoc.DocumentObjectModel;
using MigraDoc.DocumentObjectModel.Tables;
using MigraDoc.Rendering;
using PdfSharp.Fonts;

namespace CandidateAssessment.Api.Features.Reports;

/// <summary>
/// FR-35: printable one-page PDF per attempt with scores, timings, proctoring summary and interview feedback.
/// Built with MigraDoc 6.2 (MIT). Times are shown in the zone set by Reports:TimeZone (default India Standard Time).
/// </summary>
public static class CandidateReport
{
    private const string Font = "Arial";
    private const double ContentCm = 21 - 2 * 1.8;
    private const double Pad = 5; // cell padding, points

    private static readonly Color Accent = new(0x1f, 0x5f, 0xbf);
    private static readonly Color AccentSoft = new(0xea, 0xf1, 0xfb);
    private static readonly Color Ink = new(0x1d, 0x24, 0x33);
    private static readonly Color Muted = new(0x6b, 0x75, 0x83);
    private static readonly Color Line = new(0xdc, 0xe1, 0xe8);
    private static readonly Color CardFill = new(0xf4, 0xf6, 0xf9);
    private static readonly Color White = new(0xff, 0xff, 0xff);
    private static readonly Color Good = new(0x1e, 0x7e, 0x4a);
    private static readonly Color Warn = new(0xb2, 0x6a, 0x00);
    private static readonly Color Bad = new(0xc0, 0x2b, 0x2b);

    static CandidateReport()
    {
        // Windows hosting (IIS or App Service on Windows) has the fonts; Linux hosting needs a font resolver instead.
        if (OperatingSystem.IsWindows()) GlobalFontSettings.UseWindowsFontsUnderWindows = true;
    }

    public static byte[] Render(AttemptDetailDto a, TimeZoneInfo zone, DateTime generatedUtc, int flagThreshold)
    {
        string Local(DateTime? utc, string format = "dd MMM yyyy, HH:mm") =>
            utc is { } u ? TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(u, DateTimeKind.Utc), zone).ToString(format) : "—";
        static string Duration(TimeSpan t) => t.TotalHours >= 1
            ? $"{(int)t.TotalHours} h {t.Minutes} min"
            : $"{(int)t.TotalMinutes} min {t.Seconds:00} s";

        var doc = new Document();
        doc.Info.Title = $"Candidate report – {a.Candidate.Name}";
        var normal = doc.Styles[StyleNames.Normal]!;
        normal.Font.Name = Font;
        normal.Font.Size = 9;
        normal.Font.Color = Ink;

        var section = doc.AddSection();
        var setup = section.PageSetup;
        setup.PageFormat = PageFormat.A4;
        setup.TopMargin = Unit.FromCentimeter(1.4);
        setup.BottomMargin = Unit.FromCentimeter(1.8);
        setup.LeftMargin = setup.RightMargin = Unit.FromCentimeter(1.8);
        setup.FooterDistance = Unit.FromCentimeter(0.9);

        // ── Header band ──
        // One cell with a right tab stop, not two cells: adjoining shaded cells leave a hairline seam in PDF viewers.
        const double bandPad = 10;
        var band = Table(section, [ContentCm], borders: false);
        band.TopPadding = band.BottomPadding = 9;
        band.LeftPadding = band.RightPadding = bandPad;
        var bandCell = band.AddRow().Cells[0];
        bandCell.Shading.Color = Accent;
        var rightEdge = Unit.FromCentimeter(ContentCm) - Unit.FromPoint(2 * bandPad);
        void BandLine(string leftText, double leftSize, bool leftBold, string rightText, double rightSize, bool rightBold, double spaceAfter)
        {
            var p = bandCell.AddParagraph();
            p.Format.Font.Color = White;
            p.Format.SpaceAfter = spaceAfter;
            p.Format.TabStops.AddTabStop(rightEdge, TabAlignment.Right);
            var l = p.AddFormattedText(leftText);
            l.Size = leftSize;
            l.Bold = leftBold;
            p.AddTab();
            var r = p.AddFormattedText(rightText);
            r.Size = rightSize;
            r.Bold = rightBold;
        }
        BandLine("CANDIDATE ASSESSMENT REPORT", 7.5, true, $"Attempt #{a.AttemptNo}", 8.5, false, 3);
        BandLine(a.Candidate.Name, 18, true, StatusText(a.Status).ToUpperInvariant(), 11, true, 0);
        Gap(section, 10);

        // ── Candidate details ──
        var info = Table(section, [4.35, 4.35, 4.35, 4.35], borders: false);
        var labels = info.AddRow();
        var values = info.AddRow();
        labels.TopPadding = 0;
        labels.BottomPadding = 1;
        string[] infoLabels = ["PHONE", "EMAIL", "REGISTERED", "ACCESS CODE VALID UNTIL"];
        string[] infoValues = [a.Candidate.Phone, a.Candidate.Email ?? "—", Local(a.CreatedAt, "dd MMM yyyy"), Local(a.CodeExpiresAt, "dd MMM yyyy")];
        for (var i = 0; i < 4; i++)
        {
            Text(labels.Cells[i], infoLabels[i], 7, Muted, bold: true);
            Text(values.Cells[i], infoValues[i], 10);
        }
        Gap(section, 10);

        // ── Summary cards ──
        var closedSections = a.Sections.Where(s => s.Status == AttemptSectionStatus.Closed).ToList();
        int total = closedSections.Sum(s => s.Score ?? 0), max = closedSections.Sum(s => s.MaxScore);
        var timeSpent = a.Sections.Where(s => s.FinishedAt is not null).Aggregate(TimeSpan.Zero, (acc, s) => acc + (s.FinishedAt!.Value - s.StartedAt));
        var flagged = a.Sections.Count(s => s.Flagged);
        var cards = Table(section, [4.05, 0.4, 4.05, 0.4, 4.05, 0.4, 4.05], borders: false);
        cards.TopPadding = cards.BottomPadding = 7;
        cards.LeftPadding = cards.RightPadding = 8;
        var cardRow = cards.AddRow();
        Card(cardRow.Cells[0], "TOTAL SCORE", max > 0 ? $"{total} / {max}" : "—",
            max > 0 ? $"{Math.Round(100.0 * total / max)}% of answered sections" : "No section finished", Accent);
        Card(cardRow.Cells[2], "SECTIONS FINISHED", $"{closedSections.Count} of 3",
            a.Sections.Count > closedSections.Count ? $"{a.Sections.Count - closedSections.Count} still open" : a.Sections.Count == 0 ? "None started yet" : "Technical, SQL, Aptitude", Ink);
        Card(cardRow.Cells[4], "TIME SPENT", timeSpent > TimeSpan.Zero ? Duration(timeSpent) : "—", "Across finished sections", Ink);
        Card(cardRow.Cells[6], "REVIEW FLAGS", flagged == 0 ? "None" : $"{flagged} section{(flagged == 1 ? "" : "s")}",
            $"Resumes: {a.ResumeCount}", flagged == 0 ? Good : Bad);
        Gap(section, 12);

        // ── Scores ──
        Heading(section, "Scores");
        double[] scoreCols = [3.0, 2.3, 2.1, 2.2, 2.9, 2.4, 2.5];
        var scores = Table(section, scoreCols);
        Header(scores, ["Section", "Language", "Set", "Score", "Started", "Time taken", "Result"], centerFrom: 3);
        foreach (var code in new[] { "TECH", "SQL", "APT" })
        {
            var s = a.Sections.FirstOrDefault(x => x.Code == code);
            var label = code switch { "TECH" => "Technical", "SQL" => "SQL", _ => "Aptitude" };
            if (s is null)
            {
                var empty = Body(scores, [label, "—", "—", "—", "—", "—", "Not started"], centerFrom: 3);
                empty.Cells[6].Format.Font.Color = Muted;
                empty.Cells[0].Format.Font.Bold = true;
                continue;
            }
            var closed = s.Status == AttemptSectionStatus.Closed;
            var taken = s.FinishedAt is { } f ? f - s.StartedAt : (TimeSpan?)null;
            var (result, colour) = s.CloseReason switch
            {
                SectionCloseReason.Finished => ("Finished", Good),
                SectionCloseReason.TimeUp => ("Time ran out", Warn),
                SectionCloseReason.ClosedByAdmin => ("Closed by admin", Warn),
                SectionCloseReason.Malpractice => ("Malpractice", Bad),
                _ => ("In progress", Muted),
            };
            var row = Body(scores,
            [
                label, s.LanguageName ?? "—", s.SetCode, closed ? $"{s.Score} / {s.MaxScore}" : "Open",
                Local(s.StartedAt, "dd MMM, HH:mm"), taken is { } t ? Duration(t) : "—", result,
            ], centerFrom: 3);
            row.Cells[0].Format.Font.Bold = true;
            row.Cells[3].Format.Font.Bold = closed;
            row.Cells[6].Format.Font.Color = colour;
            row.Cells[6].Format.Font.Bold = true;
        }
        var totalRow = Body(scores, ["Total", "", "", max > 0 ? $"{total} / {max}" : "—", "", "", ""], centerFrom: 3);
        totalRow.Shading.Color = AccentSoft;
        totalRow.Format.Font.Bold = true;
        totalRow.Cells[3].Format.Font.Color = Accent;
        Gap(section, 12);

        // ── Proctoring ──
        Heading(section, "Proctoring");
        var proc = Table(section, [2.4, 1.6, 1.9, 2.0, 1.6, 1.8, 2.2, 1.6, 2.3]);
        Header(proc, ["Section", "Left tab", "Left window", "Screenshot", "Back tried", "Copy/paste", "Left full screen", "Resized", "Review flag"], centerFrom: 1);
        foreach (var s in a.Sections)
        {
            int C(ProctorEventType t) => s.ProctorCounts.TryGetValue(t, out var n) ? n : 0;
            int[] counts = [C(ProctorEventType.TabHidden), C(ProctorEventType.FocusLost), C(ProctorEventType.ScreenshotKey), C(ProctorEventType.BackNavigation), C(ProctorEventType.CopyPaste),
                C(ProctorEventType.FullScreenExit), C(ProctorEventType.WindowResized)];
            var row = Body(proc, [s.Name, .. counts.Select(n => n.ToString()), s.Flagged ? "FLAGGED" : "—"], centerFrom: 1);
            row.Cells[0].Format.Font.Bold = true;
            for (var i = 0; i < counts.Length; i++)
            {
                if (counts[i] == 0) row.Cells[i + 1].Format.Font.Color = Muted;
                else { row.Cells[i + 1].Format.Font.Color = Warn; row.Cells[i + 1].Format.Font.Bold = true; }
            }
            row.Cells[counts.Length + 1].Format.Font.Color = s.Flagged ? Bad : Muted;
            row.Cells[counts.Length + 1].Format.Font.Bold = s.Flagged;
        }
        if (a.Sections.Count == 0)
        {
            var none = Body(proc, ["No section started", "", "", "", "", "", ""], centerFrom: 1);
            none.Cells[0].MergeRight = 6;
            none.Cells[0].Format.Font.Color = Muted;
        }
        Note(section, $"A section is flagged for review when the candidate leaves the tab more than {flagThreshold} times. A flag does not end the test.");
        Gap(section, 8);

        // ── Interview feedback ──
        Heading(section, "Interview feedback");
        var fb = Table(section, [1.6, 2.4, 1.8, 3.4, 8.2]);
        Header(fb, ["Round", "Outcome", "Rating", "Interviewer", "Comment"], centerFrom: 0, centerTo: 2);
        for (var round = 1; round <= 3; round++)
        {
            var f = a.Feedback.FirstOrDefault(x => x.Round == round);
            var row = Body(fb, f is null
                ? [round.ToString(), "—", "—", "—", "No feedback yet"]
                : [round.ToString(), f.Outcome?.ToString() ?? "—", f.Rating is { } r ? $"{r} / 5" : "—", f.InterviewerName, f.Comment],
                centerFrom: 0, centerTo: 2);
            row.Cells[0].Format.Font.Bold = true;
            if (f is null) row.Cells[4].Format.Font.Color = Muted;
            else if (f.Outcome is { } o)
            {
                row.Cells[1].Format.Font.Bold = true;
                row.Cells[1].Format.Font.Color = o switch { FeedbackOutcome.Proceed => Good, FeedbackOutcome.Reject => Bad, _ => Warn };
            }
        }

        // ── Footer: confidentiality note on the left, page number on the right ──
        var footer = section.Footers.Primary.AddParagraph();
        footer.Format.Font.Size = 7.5;
        footer.Format.Font.Color = Muted;
        footer.Format.Borders.Top.Color = Line;
        footer.Format.Borders.Top.Width = 0.5;
        footer.Format.Borders.DistanceFromTop = 5;
        footer.Format.TabStops.AddTabStop(Unit.FromCentimeter(ContentCm), TabAlignment.Right);
        footer.AddText($"Generated {Local(generatedUtc)} ({zone.StandardName}) · Attempt {a.AttemptId} · Confidential: contains personal data");
        footer.AddTab();
        footer.AddText("Page ");
        footer.AddPageField();
        footer.AddText(" of ");
        footer.AddNumPagesField();

        var renderer = new PdfDocumentRenderer { Document = doc };
        renderer.RenderDocument();
        using var ms = new MemoryStream();
        renderer.PdfDocument.Save(ms, false);
        return ms.ToArray();
    }

    private static string StatusText(AttemptStatus s) => s == AttemptStatus.InProgress ? "In progress" : s.ToString();

    private static Paragraph Text(Cell cell, string text, double size, Color? colour = null, bool bold = false)
    {
        var p = cell.AddParagraph(text);
        p.Format.Font.Size = size;
        p.Format.Font.Bold = bold;
        if (colour is { } c) p.Format.Font.Color = c;
        return p;
    }

    private static void Card(Cell cell, string label, string value, string caption, Color valueColour)
    {
        cell.Shading.Color = CardFill;
        cell.Borders.Left.Color = valueColour;
        cell.Borders.Left.Width = 2.5;
        Text(cell, label, 6.5, Muted, bold: true).Format.SpaceAfter = 3;
        Text(cell, value, 14, valueColour, bold: true).Format.SpaceAfter = 2;
        Text(cell, caption, 7, Muted);
    }

    private static void Heading(Section section, string text)
    {
        var p = section.AddParagraph(text);
        p.Format.Font.Size = 11;
        p.Format.Font.Bold = true;
        p.Format.Font.Color = Accent;
        p.Format.SpaceAfter = 5;
        p.Format.KeepWithNext = true;
    }

    private static void Note(Section section, string text)
    {
        var p = section.AddParagraph(text);
        p.Format.Font.Size = 7.5;
        p.Format.Font.Color = Muted;
        p.Format.SpaceBefore = 4;
    }

    private static void Gap(Section section, double points)
    {
        var p = section.AddParagraph();
        p.Format.Font.Size = 1;
        p.Format.SpaceAfter = points;
    }

    /// <summary>
    /// A table exactly as wide as the text column. MigraDoc lines up cell text, not the cell edge, with the margin,
    /// so the rows are indented by the left padding to keep every border and fill inside the margins.
    /// </summary>
    private static Table Table(Section section, double[] columnsCm, bool borders = true)
    {
        var t = section.AddTable();
        t.TopPadding = t.BottomPadding = 4;
        t.LeftPadding = t.RightPadding = Pad;
        t.Rows.LeftIndent = 0;
        t.Rows.VerticalAlignment = VerticalAlignment.Center;
        t.Borders.Visible = false;
        if (borders)
        {
            t.Borders.Bottom.Color = Line;
            t.Borders.Bottom.Width = 0.5;
        }
        foreach (var w in columnsCm) t.AddColumn(Unit.FromCentimeter(w));
        return t;
    }

    private static void Align(Row row, int centerFrom, int centerTo)
    {
        for (var i = centerFrom; i <= Math.Min(centerTo, row.Cells.Count - 1); i++)
            row.Cells[i].Format.Alignment = ParagraphAlignment.Center;
    }

    private static void Header(Table t, string[] cells, int centerFrom, int centerTo = int.MaxValue)
    {
        var row = t.AddRow();
        row.HeadingFormat = true;
        row.Shading.Color = AccentSoft;
        row.Format.Font.Bold = true;
        row.Format.Font.Size = 7.5;
        row.Format.Font.Color = Accent;
        row.TopPadding = row.BottomPadding = 5;
        row.Borders.Bottom.Color = Accent;
        row.Borders.Bottom.Width = 0.75;
        for (var i = 0; i < cells.Length; i++) row.Cells[i].AddParagraph(cells[i].ToUpperInvariant());
        Align(row, centerFrom, centerTo);
    }

    private static Row Body(Table t, string[] cells, int centerFrom, int centerTo = int.MaxValue)
    {
        var row = t.AddRow();
        row.TopPadding = row.BottomPadding = 5;
        for (var i = 0; i < cells.Length; i++) row.Cells[i].AddParagraph(cells[i]);
        Align(row, centerFrom, centerTo);
        return row;
    }
}
