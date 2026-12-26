using CandidateAssessment.Api.Common;
using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CandidateAssessment.Api.Features.Feedback;

public record FeedbackInput(string? InterviewerName, string? Comment, int? Rating, FeedbackOutcome? Outcome);

/// <summary>FR-26, FR-27: one feedback entry per round; its author can edit it within the edit window. Every change is audited.</summary>
public static class FeedbackEndpoints
{
    public static void MapFeedback(this RouteGroupBuilder staff)
    {
        staff.MapPut("/attempts/{id:long}/feedback/{round:int}", SaveAsync).RequireAuthorization(Common.Auth.AdminOrInterviewerPolicy);
        staff.MapDelete("/attempts/{id:long}/feedback/{round:int}", DeleteAsync).RequireAuthorization(Common.Auth.AdminOrInterviewerPolicy);
    }

    private static async Task<IResult> SaveAsync(long id, int round, FeedbackInput body, HttpContext http, AppDbContext db,
        IAuditTrail audit, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var me = http.RequireStaffId();
        var now = clock.GetUtcNow().UtcDateTime;
        if (round is < 1 or > 3) throw ApiException.BadRequest("Round must be 1, 2 or 3.");
        var name = body.InterviewerName?.Trim() ?? "";
        var comment = body.Comment?.Trim() ?? "";
        if (name.Length is 0 or > 100) throw ApiException.BadRequest("Enter the interviewer’s name.");
        if (comment.Length == 0) throw ApiException.BadRequest("Enter a comment.");
        if (comment.Length > 4000) throw ApiException.BadRequest("Keep the comment under 4,000 characters.");
        if (body.Rating is < 1 or > 5) throw ApiException.BadRequest("Rating must be between 1 and 5.");
        if (body.Outcome is null) throw ApiException.BadRequest("Choose an outcome.");

        if (!await db.Attempts.AnyAsync(a => a.Id == id, ct)) throw ApiException.NotFound("Attempt not found.");
        var all = await db.InterviewFeedbacks.Where(f => f.AttemptId == id).ToListAsync(ct);
        var existing = all.FirstOrDefault(f => f.RoundNo == round);

        if (existing is null)
        {
            if (round > 1 && all.All(f => f.RoundNo != round - 1)) throw ApiException.Conflict($"Add round {round - 1} feedback first.");
            var created = new InterviewFeedback
            {
                AttemptId = id, RoundNo = round, InterviewerId = me, InterviewerName = name, Comment = comment,
                Rating = body.Rating, Outcome = body.Outcome, CreatedAt = now, UpdatedAt = now,
            };
            db.InterviewFeedbacks.Add(created);
            audit.Record("AddFeedback", "Attempt", $"{id}/round{round}", null, Snapshot(created));
        }
        else
        {
            if (existing.InterviewerId != me) throw ApiException.Forbidden("Only the interviewer who wrote this feedback can edit it.");
            if (now - existing.CreatedAt > TimeSpan.FromHours(options.Value.FeedbackEditWindowHours))
                throw ApiException.Conflict($"Feedback can only be edited within {options.Value.FeedbackEditWindowHours} hours.");
            var before = Snapshot(existing);
            existing.InterviewerName = name;
            existing.Comment = comment;
            existing.Rating = body.Rating;
            existing.Outcome = body.Outcome;
            existing.UpdatedAt = now;
            audit.Record("EditFeedback", "Attempt", $"{id}/round{round}", before, Snapshot(existing));
        }

        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    /// <summary>Its author can delete their own feedback within the edit window, latest round first so the rounds stay in order.</summary>
    private static async Task<IResult> DeleteAsync(long id, int round, HttpContext http, AppDbContext db,
        IAuditTrail audit, IOptions<AssessmentOptions> options, TimeProvider clock, CancellationToken ct)
    {
        var me = http.RequireStaffId();
        var now = clock.GetUtcNow().UtcDateTime;
        if (round is < 1 or > 3) throw ApiException.BadRequest("Round must be 1, 2 or 3.");
        var all = await db.InterviewFeedbacks.Where(f => f.AttemptId == id).ToListAsync(ct);
        var existing = all.FirstOrDefault(f => f.RoundNo == round) ?? throw ApiException.NotFound("Feedback not found.");
        if (existing.InterviewerId != me) throw ApiException.Forbidden("Only the interviewer who wrote this feedback can delete it.");
        if (now - existing.CreatedAt > TimeSpan.FromHours(options.Value.FeedbackEditWindowHours))
            throw ApiException.Conflict($"Feedback can only be deleted within {options.Value.FeedbackEditWindowHours} hours.");
        if (all.Any(f => f.RoundNo > round)) throw ApiException.Conflict($"Delete round {all.Max(f => f.RoundNo)} feedback first.");

        db.InterviewFeedbacks.Remove(existing);
        audit.Record("DeleteFeedback", "Attempt", $"{id}/round{round}", Snapshot(existing), null);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    private static object Snapshot(InterviewFeedback f) => new { f.InterviewerName, f.Comment, f.Rating, f.Outcome };
}
