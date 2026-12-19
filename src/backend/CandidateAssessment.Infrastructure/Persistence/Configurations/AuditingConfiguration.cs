using CandidateAssessment.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CandidateAssessment.Infrastructure.Persistence.Configurations;

internal sealed class StatusChangeConfiguration : IEntityTypeConfiguration<StatusChange>
{
    public void Configure(EntityTypeBuilder<StatusChange> e)
    {
        e.Property(x => x.Reason).HasMaxLength(500);
        e.HasIndex(x => x.AttemptId);
        e.HasOne<Attempt>().WithMany().HasForeignKey(x => x.AttemptId);
        e.HasOne<StaffUser>().WithMany().HasForeignKey(x => x.ChangedById);
    }
}

internal sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> e)
    {
        e.Property(x => x.Action).HasMaxLength(100);
        e.Property(x => x.EntityName).HasMaxLength(100);
        e.Property(x => x.EntityId).HasMaxLength(50);
        e.HasIndex(x => x.CreatedAt);
        e.HasIndex(x => new { x.EntityName, x.EntityId });
        e.HasOne<StaffUser>().WithMany().HasForeignKey(x => x.ActorId);
    }
}

internal sealed class SettingConfiguration : IEntityTypeConfiguration<Setting>
{
    public void Configure(EntityTypeBuilder<Setting> e)
    {
        e.Property(x => x.Key).HasMaxLength(100);
        e.Property(x => x.Value).HasMaxLength(1000);
        e.HasIndex(x => x.Key).IsUnique();
    }
}
