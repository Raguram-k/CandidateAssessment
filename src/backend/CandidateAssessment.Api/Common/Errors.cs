using CandidateAssessment.Domain;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Api.Common;

/// <summary>A request that can't be carried out. The message is shown to the user, so keep it plain and safe.</summary>
public class ApiException(int status, string message) : Exception(message)
{
    public int Status { get; } = status;

    public static ApiException BadRequest(string message) => new(StatusCodes.Status400BadRequest, message);
    public static ApiException Unauthorized(string message) => new(StatusCodes.Status401Unauthorized, message);
    public static ApiException Forbidden(string message) => new(StatusCodes.Status403Forbidden, message);
    public static ApiException NotFound(string message) => new(StatusCodes.Status404NotFound, message);
    public static ApiException Conflict(string message) => new(StatusCodes.Status409Conflict, message);
    public static ApiException TooMany(string message) => new(StatusCodes.Status429TooManyRequests, message);
}

/// <summary>Turns exceptions into problem+json responses with a "detail" the frontend displays.</summary>
public sealed class ErrorHandler(IProblemDetailsService problems, ILogger<ErrorHandler> log) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext http, Exception ex, CancellationToken ct)
    {
        var (status, detail) = ex switch
        {
            ApiException a => (a.Status, a.Message),
            DomainRuleException d => (StatusCodes.Status422UnprocessableEntity, d.Message),
            DbUpdateConcurrencyException => (StatusCodes.Status409Conflict, "Someone else changed this record. Reload and try again."),
            DbUpdateException => (StatusCodes.Status409Conflict, "The change conflicts with existing data. Reload and try again."),
            BadHttpRequestException b => (b.StatusCode, "The request was not in the expected format."),
            _ => (StatusCodes.Status500InternalServerError, "Something went wrong on the server. Please try again."),
        };
        if (status >= 500) log.LogError(ex, "Unhandled error for {Method} {Path}", http.Request.Method, http.Request.Path);
        else if (ex is DbUpdateException) log.LogWarning(ex, "Database conflict for {Method} {Path}", http.Request.Method, http.Request.Path);

        http.Response.StatusCode = status;
        return await problems.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = http,
            Exception = ex,
            ProblemDetails = new ProblemDetails { Status = status, Detail = detail, Title = ReasonPhrase(status) },
        });
    }

    private static string ReasonPhrase(int status) => Microsoft.AspNetCore.WebUtilities.ReasonPhrases.GetReasonPhrase(status);
}
