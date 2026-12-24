using CandidateAssessment.Domain;
using CandidateAssessment.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CandidateAssessment.Infrastructure.Persistence;

/// <summary>
/// The single database context. Table rules (lengths, unique indexes, relationships) live in one
/// <c>IEntityTypeConfiguration</c> per entity under <c>Configurations/</c>.
/// </summary>
public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<StaffUser> StaffUsers => Set<StaffUser>();
    public DbSet<StaffUserRole> StaffUserRoles => Set<StaffUserRole>();
    public DbSet<Candidate> Candidates => Set<Candidate>();
    public DbSet<CandidateCv> CandidateCvs => Set<CandidateCv>();
    public DbSet<Attempt> Attempts => Set<Attempt>();
    public DbSet<Section> Sections => Set<Section>();
    public DbSet<Language> Languages => Set<Language>();
    public DbSet<QuestionSet> QuestionSets => Set<QuestionSet>();
    public DbSet<Question> Questions => Set<Question>();
    public DbSet<QuestionVersion> QuestionVersions => Set<QuestionVersion>();
    public DbSet<QuestionOption> QuestionOptions => Set<QuestionOption>();
    public DbSet<AttemptSection> AttemptSections => Set<AttemptSection>();
    public DbSet<AttemptQuestion> AttemptQuestions => Set<AttemptQuestion>();
    public DbSet<Response> Responses => Set<Response>();
    public DbSet<ProctorEvent> ProctorEvents => Set<ProctorEvent>();
    public DbSet<InterviewFeedback> InterviewFeedbacks => Set<InterviewFeedback>();
    public DbSet<StatusChange> StatusChanges => Set<StatusChange>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<Setting> Settings => Set<Setting>();

    protected override void ConfigureConventions(ModelConfigurationBuilder c)
    {
        c.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();

        // Enums are stored as readable strings.
        c.Properties<StaffRole>().HaveConversion<string>().HaveMaxLength(30);
        c.Properties<AttemptStatus>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<AttemptSectionStatus>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<SectionCloseReason>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<SetStatus>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<ProctorEventType>().HaveConversion<string>().HaveMaxLength(30);
        c.Properties<FeedbackOutcome>().HaveConversion<string>().HaveMaxLength(20);
        c.Properties<ReferralSource>().HaveConversion<string>().HaveMaxLength(30);
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

        // Nothing is ever deleted through a cascade: history must survive (design doc, FR-23).
        foreach (var fk in b.Model.GetEntityTypes().SelectMany(e => e.GetForeignKeys()))
            fk.DeleteBehavior = DeleteBehavior.Restrict;
    }
}
