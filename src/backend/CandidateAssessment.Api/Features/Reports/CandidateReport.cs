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
    private static readonly Color Accent = new(0x1f, 0x5f, 0xbf);
    private static readonly Color Muted = new(0x6b, 0x75, 0x83);
    private static readonly Color HeaderFill = new(0xe6, 0xee, 0xfa);

    static CandidateReport()
    {
        // Windows hosting (IIS or App Service on Windows) has the fonts; Linux hosting needs a font resolver instead.
        if (OperatingSystem.IsWindows()) GlobalFontSettings.UseWindowsFontsUnderWindows = true;
    }

    public static byte[] Render(AttemptDetailDto a, TimeZoneInfo zone, DateTime generatedUtc, int flagThreshold)
    {
        string Local(DateTime? utc, string format = "dd MMM yyyy, HH:mm") =>
            utc is { } u ? TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(u, DateTimeKind.Utc), zone).ToString(format) : "—";

        var doc = new Document();
        doc.Info.Title = $"Candidate report – {a.Candidate.Name}";
        var normal = doc.Styles[StyleNames.Normal]!;
        normal.Font.Name = Font;
        normal.Font.Size = 9.5;
        normal.ParagraphFormat.SpaceAfter = 2;

        var section = doc.AddSection();
        var setup = section.PageSetup;
        setup.PageFormat = PageFormat.A4;
        setup.TopMargin = setup.BottomMargin = Unit.FromCentimeter(1.6);
        setup.LeftMargin = setup.RightMargin = Unit.FromCentimeter(1.8);
        var width = Unit.FromCentimeter(21 - 3.6);

        // Header
        var title = section.AddParagraph("Candidate assessment report");
        title.Format.Font.Size = 8.5;
        title.Format.Font.Color = Muted;
        var name = section.AddParagraph(a.Candidate.Name);
        name.Format.Font.Size = 18;
        name.Format.Font.Bold = true;
        name.Format.Font.Color = Accent;
        name.Format.SpaceAfter = 6;

        var info = Table(section, [4.2, 4.2, 4.2, 4.8]);
        Row(info, false, ["Phone", "Email", "Attempt", "Status"], muted: true);
        Row(info, false, [a.Candidate.Phone, a.Candidate.Email ?? "—", $"#{a.AttemptNo} · registered {Local(a.CreatedAt, "dd MMM yyyy")}", StatusText(a.Status)]);
        info.Borders.Visible = false;
        Gap(section, 8);

        // Scores
        Heading(section, "Scores");
        var scores = Table(section, [3.2, 2.4, 1.9, 2.0, 2.6, 2.4, 2.9]);
        Row(scores, true, ["Section", "Language", "Set", "Score", "Started", "Time taken", "Closed"]);
        int total = 0, max = 0;
        foreach (var code in new[] { "TECH", "SQL", "APT" })
        {
            var s = a.Sections.FirstOrDefault(x => x.Code == code);
            var label = code switch { "TECH" => "Technical", "SQL" => "SQL", _ => "Aptitude" };
            if (s is null) { Row(scores, false, [label, "—", "—", "—", "—", "—", "Not started"]); continue; }
            var closed = s.Status == AttemptSectionStatus.Closed;
            if (closed) { total += s.Score ?? 0; max += s.MaxScore; }
            var taken = s.FinishedAt is { } f ? (f - s.StartedAt) : (TimeSpan?)null;
            Row(scores, false,
            [
                label, s.LanguageName ?? "—", s.SetCode, closed ? $"{s.Score} / {s.MaxScore}" : "open",
                Local(s.StartedAt, "dd MMM, HH:mm"), taken is { } t ? $"{(int)t.TotalMinutes} min {t.Seconds:00} s" : "—",
                s.CloseReason switch
                {
                    SectionCloseReason.Finished => "Finished",
                    SectionCloseReason.TimeUp => "Time ran out",
                    SectionCloseReason.ClosedByAdmin => "Closed by admin",
                    SectionCloseReason.Malpractice => "Malpractice",
                    _ => "In progress",
                },
            ]);
        }
        var totalRow = Row(scores, false, ["Total", "", "", max > 0 ? $"{total} / {max}" : "—", "", "", ""]);
        totalRow.Format.Font.Bold = true;
        Gap(section, 8);

        // Proctoring
        Heading(section, "Proctoring");
        var proc = Table(section, [3.2, 2.3, 2.3, 2.3, 2.3, 2.3, 2.7]);
        Row(proc, true, ["Section", "Left tab", "Back tried", "Copy/paste", "Full screen left", "Resized", "Review flag"]);
        foreach (var s in a.Sections)
        {
            int C(ProctorEventType t) => s.ProctorCounts.TryGetValue(t, out var n) ? n : 0;
            Row(proc, false,
            [
                s.Name, C(ProctorEventType.TabHidden).ToString(), C(ProctorEventType.BackNavigation).ToString(),
                C(ProctorEventType.CopyPaste).ToString(), C(ProctorEventType.FullScreenExit).ToString(),
                C(ProctorEventType.WindowResized).ToString(), s.Flagged ? "FLAGGED" : "—",
            ]);
        }
        if (a.Sections.Count == 0) Row(proc, false, ["No section started", "", "", "", "", "", ""]);
        var note = section.AddParagraph($"A section is flagged for review when the candidate leaves the tab more than {flagThreshold} times. A flag does not end the test. Resumes: {a.ResumeCount}.");
        note.Format.Font.Size = 8;
        note.Format.Font.Color = Muted;
        Gap(section, 6);

        // Feedback
        Heading(section, "Interview feedback");
        var fb = Table(section, [1.6, 2.2, 1.6, 3.4, 8.6]);
        Row(fb, true, ["Round", "Outcome", "Rating", "Interviewer", "Comment"]);
        for (var round = 1; round <= 3; round++)
        {
            var f = a.Feedback.FirstOrDefault(x => x.Round == round);
            Row(fb, false, f is null
                ? [round.ToString(), "—", "—", "—", "No feedback yet"]
                : [round.ToString(), f.Outcome?.ToString() ?? "—", f.Rating is { } r ? $"{r} / 5" : "—", f.InterviewerName, f.Comment]);
        }

        // Footer
        var footer = section.Footers.Primary.AddParagraph(
            $"Generated {Local(generatedUtc)} ({zone.StandardName}) · Attempt {a.AttemptId} · Confidential: contains personal data");
        footer.Format.Font.Size = 7.5;
        footer.Format.Font.Color = Muted;
        _ = width;

        var renderer = new PdfDocumentRenderer { Document = doc };
        renderer.RenderDocument();
        using var ms = new MemoryStream();
        renderer.PdfDocument.Save(ms, false);
        return ms.ToArray();
    }

    private static string StatusText(AttemptStatus s) => s == AttemptStatus.InProgress ? "In progress" : s.ToString();

    private static void Heading(Section section, string text)
    {
        var p = section.AddParagraph(text);
        p.Format.Font.Size = 11.5;
        p.Format.Font.Bold = true;
        p.Format.SpaceBefore = 4;
        p.Format.SpaceAfter = 4;
    }

    private static void Gap(Section section, double points) => section.AddParagraph().Format.SpaceAfter = points;

    private static Table Table(Section section, double[] columnsCm)
    {
        var t = section.AddTable();
        t.Borders.Color = new Color(0xd9, 0xdd, 0xe3);
        t.Borders.Width = 0.5;
        t.TopPadding = t.BottomPadding = 2.5;
        t.LeftPadding = t.RightPadding = 4;
        foreach (var w in columnsCm) t.AddColumn(Unit.FromCentimeter(w));
        return t;
    }

    private static Row Row(Table t, bool header, string[] cells, bool muted = false)
    {
        var row = t.AddRow();
        if (header)
        {
            row.HeadingFormat = true;
            row.Shading.Color = HeaderFill;
            row.Format.Font.Bold = true;
            row.Format.Font.Size = 8.5;
        }
        if (muted)
        {
            row.Format.Font.Size = 8;
            row.Format.Font.Color = Muted;
        }
        for (var i = 0; i < cells.Length; i++) row.Cells[i].AddParagraph(cells[i]);
        return row;
    }
}
