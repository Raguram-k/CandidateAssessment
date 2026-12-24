using CandidateAssessment.Api.Common;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Api.Features.Candidates;

public record CandidateCvDto(string FileName, long SizeBytes, DateTime UploadedAt);

/// <summary>
/// The candidate's CV: one file per candidate, kept in the database. Admins upload, replace or remove it; anyone who can
/// see the candidate can download it. The type is decided from the file's first bytes, not from its name or the browser.
/// </summary>
public static class CandidateCvEndpoints
{
    public const long MaxBytes = 5 * 1024 * 1024;

    public static void MapCandidateCv(this RouteGroupBuilder staff)
    {
        // Staff cookies are SameSite=Strict, so another site cannot post a form here with them (as for question imports).
        staff.MapPost("/candidates/{id:long}/cv", UploadAsync).RequireAuthorization(Common.Auth.AdminPolicy).DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(MaxBytes + 64 * 1024));
        staff.MapGet("/candidates/{id:long}/cv", DownloadAsync).RequireAuthorization(Common.Auth.AdminOrInterviewerPolicy);
        staff.MapDelete("/candidates/{id:long}/cv", DeleteAsync).RequireAuthorization(Common.Auth.AdminPolicy);
    }

    public static Task<CandidateCvDto?> InfoAsync(AppDbContext db, long candidateId, CancellationToken ct) =>
        db.CandidateCvs.AsNoTracking().Where(x => x.CandidateId == candidateId)
            .Select(x => new CandidateCvDto(x.FileName, x.SizeBytes, x.CreatedAt)).FirstOrDefaultAsync(ct);

    private static async Task<CandidateCvDto> UploadAsync(long id, IFormFile? file, HttpContext http, AppDbContext db, IAuditTrail audit,
        TimeProvider clock, CancellationToken ct)
    {
        if (!await db.Candidates.AnyAsync(c => c.Id == id, ct)) throw ApiException.NotFound("Candidate not found.");
        if (file is null || file.Length == 0) throw ApiException.BadRequest("Choose a CV file to upload.");
        if (file.Length > MaxBytes) throw ApiException.BadRequest("The CV is larger than 5 MB.");

        using var buffer = new MemoryStream((int)file.Length);
        await file.CopyToAsync(buffer, ct);
        var bytes = buffer.ToArray();
        var name = SafeFileName(file.FileName);
        var type = DetectType(bytes, Path.GetExtension(name))
            ?? throw ApiException.BadRequest("Upload the CV as a PDF or Word file (.pdf, .doc or .docx).");

        var now = clock.GetUtcNow().UtcDateTime;
        var cv = await db.CandidateCvs.FirstOrDefaultAsync(x => x.CandidateId == id, ct);
        var previous = cv is null ? null : new { cv.FileName, cv.SizeBytes };
        if (cv is null)
        {
            cv = new CandidateCv { CandidateId = id, FileName = name, ContentType = type, Content = bytes };
            db.CandidateCvs.Add(cv);
        }
        cv.FileName = name;
        cv.ContentType = type;
        cv.Content = bytes;
        cv.SizeBytes = bytes.LongLength;
        cv.UploadedById = http.RequireStaffId();
        cv.CreatedAt = now;
        audit.Record(previous is null ? "UploadCv" : "ReplaceCv", "Candidate", id, previous, new { FileName = name, SizeBytes = bytes.LongLength });
        await db.SaveChangesAsync(ct);
        return new CandidateCvDto(cv.FileName, cv.SizeBytes, cv.CreatedAt);
    }

    private static async Task<IResult> DownloadAsync(long id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var cv = await db.CandidateCvs.AsNoTracking().FirstOrDefaultAsync(x => x.CandidateId == id, ct)
            ?? throw ApiException.NotFound("This candidate has no CV.");
        // Always a download, never shown inside the app, and the browser must not guess another type.
        http.Response.Headers.XContentTypeOptions = "nosniff";
        return Results.File(cv.Content, cv.ContentType, cv.FileName);
    }

    private static async Task<IResult> DeleteAsync(long id, AppDbContext db, IAuditTrail audit, CancellationToken ct)
    {
        var cv = await db.CandidateCvs.FirstOrDefaultAsync(x => x.CandidateId == id, ct);
        if (cv is null) return Results.NoContent();
        audit.Record("RemoveCv", "Candidate", id, new { cv.FileName, cv.SizeBytes }, null);
        db.CandidateCvs.Remove(cv);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    /// <summary>PDF, Word 97-2003 or Word (.docx), recognised by their signatures. Anything else is refused.</summary>
    internal static string? DetectType(ReadOnlySpan<byte> b, string extension)
    {
        var ext = extension.ToLowerInvariant();
        if (b.StartsWith("%PDF-"u8)) return "application/pdf";
        if (b.StartsWith(new byte[] { 0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1 }) && ext == ".doc") return "application/msword";
        if (b.StartsWith("PK\x03\x04"u8) && ext == ".docx")
            return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        return null;
    }

    /// <summary>The name only (no folders), printable characters, at most 200 long; "cv" if nothing is left.</summary>
    internal static string SafeFileName(string? raw)
    {
        var name = Path.GetFileName((raw ?? "").Replace('\\', '/'));
        name = new string([.. name.Where(ch => !char.IsControl(ch) && ch is not ('"' or '<' or '>' or '|' or ':' or '*' or '?'))]).Trim();
        if (name.Length > 200)
        {
            var ext = Path.GetExtension(name);
            name = name[..(200 - ext.Length)] + ext;
        }
        return name.Length == 0 || name.StartsWith('.') ? "cv" + name : name;
    }
}
