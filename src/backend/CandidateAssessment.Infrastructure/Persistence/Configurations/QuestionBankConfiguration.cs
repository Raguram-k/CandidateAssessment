using CandidateAssessment.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CandidateAssessment.Infrastructure.Persistence.Configurations;

internal sealed class SectionConfiguration : IEntityTypeConfiguration<Section>
{
    public void Configure(EntityTypeBuilder<Section> e)
    {
        e.Property(x => x.Code).HasMaxLength(10);
        e.Property(x => x.Name).HasMaxLength(50);
        e.HasIndex(x => x.Code).IsUnique();
        e.HasData(ReferenceData.Sections);
    }
}

internal sealed class LanguageConfiguration : IEntityTypeConfiguration<Language>
{
    public void Configure(EntityTypeBuilder<Language> e)
    {
        e.Property(x => x.Code).HasMaxLength(10);
        e.Property(x => x.Name).HasMaxLength(50);
        e.HasIndex(x => x.Code).IsUnique();
        e.HasData(ReferenceData.Languages);
    }
}

internal sealed class QuestionSetConfiguration : IEntityTypeConfiguration<QuestionSet>
{
    public void Configure(EntityTypeBuilder<QuestionSet> e)
    {
        e.Property(x => x.SetCode).HasMaxLength(20);
        e.HasIndex(x => new { x.SectionId, x.LanguageId, x.SetCode }).IsUnique();
        e.HasMany(x => x.Questions).WithOne().HasForeignKey(x => x.QuestionSetId);
    }
}

internal sealed class QuestionConfiguration : IEntityTypeConfiguration<Question>
{
    public void Configure(EntityTypeBuilder<Question> e)
    {
        e.HasIndex(x => new { x.QuestionSetId, x.QuestionNo }).IsUnique();
        e.HasMany(x => x.Versions).WithOne().HasForeignKey(x => x.QuestionId);
        e.HasOne<QuestionVersion>().WithMany().HasForeignKey(x => x.CurrentVersionId);
    }
}

internal sealed class QuestionVersionConfiguration : IEntityTypeConfiguration<QuestionVersion>
{
    public void Configure(EntityTypeBuilder<QuestionVersion> e)
    {
        // Multi-line text with code formatting kept (FR-28): no length limit.
        e.Property(x => x.Text);
        e.HasIndex(x => new { x.QuestionId, x.VersionNo }).IsUnique();
        e.HasMany(x => x.Options).WithOne().HasForeignKey(x => x.QuestionVersionId);
    }
}

internal sealed class QuestionOptionConfiguration : IEntityTypeConfiguration<QuestionOption>
{
    public void Configure(EntityTypeBuilder<QuestionOption> e)
    {
        e.Property(x => x.Label).HasMaxLength(1);
        e.Property(x => x.Text).HasMaxLength(2000);
        e.HasIndex(x => new { x.QuestionVersionId, x.Label }).IsUnique();
        // FR-16: exactly one correct option per version, also enforced in the service.
        e.HasIndex(x => x.QuestionVersionId, "UX_QuestionOption_OneCorrect")
            .IsUnique()
            .HasFilter("[IsCorrect] = 1");
    }
}
