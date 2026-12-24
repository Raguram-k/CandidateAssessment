using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CandidateAssessment.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261224115759_CandidateReferralAndCv : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "Referral",
            table: "Candidates",
            type: "nvarchar(30)",
            maxLength: 30,
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "ReferredBy",
            table: "Candidates",
            type: "nvarchar(100)",
            maxLength: 100,
            nullable: true);

        migrationBuilder.CreateTable(
            name: "CandidateCvs",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                CandidateId = table.Column<long>(type: "bigint", nullable: false),
                FileName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                SizeBytes = table.Column<long>(type: "bigint", nullable: false),
                Content = table.Column<byte[]>(type: "varbinary(max)", nullable: false),
                UploadedById = table.Column<long>(type: "bigint", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CandidateCvs", x => x.Id);
                table.ForeignKey(
                    name: "FK_CandidateCvs_Candidates_CandidateId",
                    column: x => x.CandidateId,
                    principalTable: "Candidates",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_CandidateCvs_StaffUsers_UploadedById",
                    column: x => x.UploadedById,
                    principalTable: "StaffUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_CandidateCvs_CandidateId",
            table: "CandidateCvs",
            column: "CandidateId",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_CandidateCvs_UploadedById",
            table: "CandidateCvs",
            column: "UploadedById");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "CandidateCvs");

        migrationBuilder.DropColumn(
            name: "Referral",
            table: "Candidates");

        migrationBuilder.DropColumn(
            name: "ReferredBy",
            table: "Candidates");
    }
}
