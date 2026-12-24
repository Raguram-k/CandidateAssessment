using CandidateAssessment.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CandidateAssessment.Infrastructure.Persistence.Configurations;

internal sealed class StaffUserConfiguration : IEntityTypeConfiguration<StaffUser>
{
    public void Configure(EntityTypeBuilder<StaffUser> e)
    {
        e.Property(x => x.Username).HasMaxLength(64);
        e.Property(x => x.DisplayName).HasMaxLength(100);
        e.Property(x => x.PasswordHash).HasMaxLength(200);
        e.ComplexProperty(x => x.Lockout);
        e.HasIndex(x => x.Username).IsUnique();
        e.HasMany(x => x.Roles).WithOne().HasForeignKey(x => x.StaffUserId);
    }
}

internal sealed class StaffUserRoleConfiguration : IEntityTypeConfiguration<StaffUserRole>
{
    public void Configure(EntityTypeBuilder<StaffUserRole> e)
    {
        e.HasIndex(x => new { x.StaffUserId, x.Role }).IsUnique();
    }
}

internal sealed class CandidateConfiguration : IEntityTypeConfiguration<Candidate>
{
    public void Configure(EntityTypeBuilder<Candidate> e)
    {
        e.Property(x => x.Name).HasMaxLength(100);
        e.Property(x => x.Phone).HasMaxLength(10).IsFixedLength();
        e.Property(x => x.Email).HasMaxLength(254);
        e.Property(x => x.ReferredBy).HasMaxLength(100);
        e.ComplexProperty(x => x.Lockout);
        e.HasIndex(x => x.Phone).IsUnique();
        e.HasIndex(x => x.Name);
        e.HasOne<StaffUser>().WithMany().HasForeignKey(x => x.CreatedById);
        e.HasMany(x => x.Attempts).WithOne(x => x.Candidate).HasForeignKey(x => x.CandidateId);
        e.HasOne(x => x.Cv).WithOne().HasForeignKey<CandidateCv>(x => x.CandidateId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class CandidateCvConfiguration : IEntityTypeConfiguration<CandidateCv>
{
    public void Configure(EntityTypeBuilder<CandidateCv> e)
    {
        e.Property(x => x.FileName).HasMaxLength(200);
        e.Property(x => x.ContentType).HasMaxLength(100);
        e.HasIndex(x => x.CandidateId).IsUnique();
        e.HasOne<StaffUser>().WithMany().HasForeignKey(x => x.UploadedById).OnDelete(DeleteBehavior.Restrict);
    }
}
