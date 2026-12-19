using CandidateAssessment.Infrastructure.Attempts;
using CandidateAssessment.Infrastructure.Auditing;
using CandidateAssessment.Infrastructure.BackgroundJobs;
using CandidateAssessment.Infrastructure.Persistence;
using CandidateAssessment.Infrastructure.Security;
using CandidateAssessment.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace CandidateAssessment.Infrastructure;

public static class DependencyInjection
{
    /// <summary>Database, security primitives, audit trail and settings. The caller registers <see cref="ICurrentActor"/>.</summary>
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<AppDbContext>(o =>
            o.UseSqlServer(config.GetConnectionString("Default")));

        services.AddOptions<AssessmentOptions>()
            .Bind(config.GetSection(AssessmentOptions.Section))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddOptions<Argon2Options>().Bind(config.GetSection(Argon2Options.Section));

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<ISecretHasher, Argon2SecretHasher>();
        services.AddSingleton<IAccessCodeGenerator, AccessCodeGenerator>();
        services.AddScoped<IAuditTrail, AuditTrail>();
        services.AddScoped<InitialSuperAdmin>();
        services.AddScoped<AttemptLifecycle>();
        services.AddHostedService<DeadlineJob>();

        return services;
    }
}
