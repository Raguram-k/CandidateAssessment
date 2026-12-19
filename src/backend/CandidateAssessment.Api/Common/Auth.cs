using System.Security.Claims;
using CandidateAssessment.Domain;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Api.Common;

/// <summary>
/// Two separate cookie sessions (design doc, NFR Security): staff and candidate. A candidate cookie can
/// only reach /candidate endpoints, and only for its own attempt. Both are HttpOnly and SameSite=Strict.
/// </summary>
public static class Auth
{
    public const string StaffScheme = "Staff";
    public const string CandidateScheme = "Candidate";

    public const string StaffPolicy = "Staff";
    public const string CandidatePolicy = "Candidate";
    public const string AdminPolicy = "Admin";
    public const string AuthorPolicy = "QuestionAuthor";
    public const string AdminOrInterviewerPolicy = "AdminOrInterviewer";
    public const string SuperAdminPolicy = "SuperAdmin";

    public const string AttemptIdClaim = "attempt";
    /// <summary>Part of the access-code hash: a new code (FR-3) or re-permit ends sessions signed in with the old one.</summary>
    public const string CodeStampClaim = "stamp";

    public static IServiceCollection AddAppAuth(this IServiceCollection services, IHostEnvironment env)
    {
        services.AddAuthentication(StaffScheme)
            .AddCookie(StaffScheme, o => Configure(o, "ca.staff", TimeSpan.FromHours(10), env, ValidateStaffAsync))
            .AddCookie(CandidateScheme, o => Configure(o, "ca.candidate", TimeSpan.FromHours(6), env, ValidateCandidateAsync));

        services.AddAuthorizationBuilder()
            .AddPolicy(StaffPolicy, p => p.AddAuthenticationSchemes(StaffScheme).RequireAuthenticatedUser())
            .AddPolicy(CandidatePolicy, p => p.AddAuthenticationSchemes(CandidateScheme).RequireClaim(AttemptIdClaim))
            .AddPolicy(AdminPolicy, p => Roles(p, StaffRole.Admin))
            .AddPolicy(AuthorPolicy, p => Roles(p, StaffRole.QuestionAuthor))
            .AddPolicy(AdminOrInterviewerPolicy, p => Roles(p, StaffRole.Admin, StaffRole.Interviewer))
            .AddPolicy(SuperAdminPolicy, p => Roles(p));

        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentActor, CurrentActor>();
        return services;
    }

    /// <summary>Super admins hold every right an admin has, and more (design doc, Users and roles).</summary>
    private static void Roles(Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder p, params StaffRole[] roles) =>
        p.AddAuthenticationSchemes(StaffScheme).RequireAuthenticatedUser()
         .RequireRole([nameof(StaffRole.SuperAdmin), .. roles.Select(r => r.ToString())]);

    private static void Configure(CookieAuthenticationOptions o, string name, TimeSpan lifetime, IHostEnvironment env,
        Func<CookieValidatePrincipalContext, Task> validate)
    {
        o.Cookie.Name = name;
        o.Cookie.HttpOnly = true;
        o.Cookie.SameSite = SameSiteMode.Strict;
        o.Cookie.SecurePolicy = env.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
        o.Cookie.Path = "/api";
        o.ExpireTimeSpan = lifetime;
        o.SlidingExpiration = true;
        // An API answers 401/403; it never redirects to a sign-in page.
        o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = StatusCodes.Status401Unauthorized; return Task.CompletedTask; };
        o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = StatusCodes.Status403Forbidden; return Task.CompletedTask; };
        o.Events.OnValidatePrincipal = validate;
    }

    /// <summary>Signs a staff member out at once if their account is deactivated; refreshes roles if they changed.</summary>
    private static async Task ValidateStaffAsync(CookieValidatePrincipalContext c)
    {
        var id = c.Principal?.StaffUserId();
        var db = c.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
        var user = id is null ? null : await db.StaffUsers.AsNoTracking().Include(u => u.Roles).FirstOrDefaultAsync(u => u.Id == id);
        if (user is not { IsActive: true }) { c.RejectPrincipal(); return; }

        var current = c.Principal!.FindAll(ClaimTypes.Role).Select(r => r.Value).Order();
        var stored = user.Roles.Select(r => r.Role.ToString()).Order();
        if (!current.SequenceEqual(stored))
        {
            c.ReplacePrincipal(StaffPrincipal(user.Id, user.Username, user.DisplayName, user.Roles.Select(r => r.Role)));
            c.ShouldRenew = true;
        }
    }

    /// <summary>Ends a candidate session when its access code has been replaced.</summary>
    private static async Task ValidateCandidateAsync(CookieValidatePrincipalContext c)
    {
        var attemptId = c.Principal?.AttemptId();
        var stamp = c.Principal?.FindFirstValue(CodeStampClaim);
        var db = c.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
        var hash = attemptId is null ? null : await db.Attempts.Where(a => a.Id == attemptId).Select(a => a.AccessCodeHash).FirstOrDefaultAsync();
        if (hash is null || Stamp(hash) != stamp) c.RejectPrincipal();
    }

    public static string Stamp(string accessCodeHash) => accessCodeHash[^12..];

    public static ClaimsPrincipal StaffPrincipal(long id, string username, string displayName, IEnumerable<StaffRole> roles)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, id.ToString()),
            new(ClaimTypes.Name, username),
            new(ClaimTypes.GivenName, displayName),
        };
        claims.AddRange(roles.Select(r => new Claim(ClaimTypes.Role, r.ToString())));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, StaffScheme));
    }

    public static ClaimsPrincipal CandidatePrincipal(long attemptId, string accessCodeHash) =>
        new(new ClaimsIdentity([new Claim(AttemptIdClaim, attemptId.ToString()), new Claim(CodeStampClaim, Stamp(accessCodeHash))], CandidateScheme));

    public static long? StaffUserId(this ClaimsPrincipal p) =>
        p.Identity?.AuthenticationType == StaffScheme && long.TryParse(p.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    public static long? AttemptId(this ClaimsPrincipal p) =>
        long.TryParse(p.FindFirstValue(AttemptIdClaim), out var id) ? id : null;

    public static long RequireStaffId(this HttpContext http) =>
        http.User.StaffUserId() ?? throw ApiException.Unauthorized("Please sign in.");

    public static long RequireAttemptId(this HttpContext http) =>
        http.User.AttemptId() ?? throw ApiException.Unauthorized("Your session has ended. Please sign in again.");

    public static Task SignInStaffAsync(this HttpContext http, ClaimsPrincipal p) => http.SignInAsync(StaffScheme, p);
    public static Task SignInCandidateAsync(this HttpContext http, ClaimsPrincipal p) => http.SignInAsync(CandidateScheme, p);
}

/// <summary>The staff member behind the current request, for the audit log.</summary>
public sealed class CurrentActor(IHttpContextAccessor http) : ICurrentActor
{
    public long? StaffUserId => http.HttpContext?.User.StaffUserId();
}
