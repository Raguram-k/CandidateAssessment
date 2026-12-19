using CandidateAssessment.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CandidateAssessment.Infrastructure.Persistence.Configurations;

internal sealed class AttemptConfiguration : IEntityTypeConfiguration<Attempt>
{
    public void Configure(EntityTypeBuilder<Attempt> e)
    {
        e.Property(x => x.AccessCodeHash).HasMaxLength(200);
        e.HasIndex(x => new { x.CandidateId, x.AttemptNo }).IsUnique();
        e.HasIndex(x => x.Status);
        e.HasMany(x => x.Sections).WithOne().HasForeignKey(x => x.AttemptId);
        e.HasMany(x => x.Feedback).WithOne().HasForeignKey(x => x.AttemptId);
    }
}

internal sealed class AttemptSectionConfiguration : IEntityTypeConfiguration<AttemptSection>
{
    public void Configure(EntityTypeBuilder<AttemptSection> e)
    {
        e.HasIndex(x => new { x.AttemptId, x.SectionId }).IsUnique();
        // The deadline job looks for open sections past their deadline.
        e.HasIndex(x => new { x.Status, x.DeadlineAt });
        e.HasOne(x => x.Section).WithMany().HasForeignKey(x => x.SectionId);
        e.HasOne<Language>().WithMany().HasForeignKey(x => x.LanguageId);
        e.HasOne<QuestionSet>().WithMany().HasForeignKey(x => x.QuestionSetId);
        e.HasMany(x => x.Questions).WithOne().HasForeignKey(x => x.AttemptSectionId);
        e.HasMany(x => x.ProctorEvents).WithOne().HasForeignKey(x => x.AttemptSectionId);
    }
}

internal sealed class AttemptQuestionConfiguration : IEntityTypeConfiguration<AttemptQuestion>
{
    public void Configure(EntityTypeBuilder<AttemptQuestion> e)
    {
        e.Property(x => x.OptionOrder).HasMaxLength(200);
        e.HasIndex(x => new { x.AttemptSectionId, x.Position }).IsUnique();
        e.HasOne(x => x.QuestionVersion).WithMany().HasForeignKey(x => x.QuestionVersionId);
        e.HasOne(x => x.Response).WithOne().HasForeignKey<Response>(x => x.AttemptQuestionId);
    }
}

internal sealed class ResponseConfiguration : IEntityTypeConfiguration<Response>
{
    public void Configure(EntityTypeBuilder<Response> e)
    {
        // One answer per question: saving the same answer twice has no extra effect.
        e.HasIndex(x => x.AttemptQuestionId).IsUnique();
        e.HasOne<QuestionOption>().WithMany().HasForeignKey(x => x.QuestionOptionId);
    }
}

internal sealed class ProctorEventConfiguration : IEntityTypeConfiguration<ProctorEvent>
{
    public void Configure(EntityTypeBuilder<ProctorEvent> e)
    {
        e.Property(x => x.Detail).HasMaxLength(500);
        e.HasIndex(x => new { x.AttemptSectionId, x.Type });
    }
}

internal sealed class InterviewFeedbackConfiguration : IEntityTypeConfiguration<InterviewFeedback>
{
    public void Configure(EntityTypeBuilder<InterviewFeedback> e)
    {
        e.Property(x => x.Comment).HasMaxLength(4000);
        e.Property(x => x.InterviewerName).HasMaxLength(100);
        e.HasIndex(x => new { x.AttemptId, x.RoundNo }).IsUnique();
        e.HasOne<StaffUser>().WithMany().HasForeignKey(x => x.InterviewerId);
        e.ToTable(t =>
        {
            t.HasCheckConstraint("CK_InterviewFeedback_RoundNo", "[RoundNo] BETWEEN 1 AND 3");
            t.HasCheckConstraint("CK_InterviewFeedback_Rating", "[Rating] IS NULL OR [Rating] BETWEEN 1 AND 5");
        });
    }
}
