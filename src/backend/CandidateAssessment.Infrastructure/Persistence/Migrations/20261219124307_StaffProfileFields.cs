using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CandidateAssessment.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261219124307_StaffProfileFields : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "LastSignInAt",
            table: "StaffUsers",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "PasswordChangedAt",
            table: "StaffUsers",
            type: "datetime2",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "PreviousSignInAt",
            table: "StaffUsers",
            type: "datetime2",
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "LastSignInAt",
            table: "StaffUsers");

        migrationBuilder.DropColumn(
            name: "PasswordChangedAt",
            table: "StaffUsers");

        migrationBuilder.DropColumn(
            name: "PreviousSignInAt",
            table: "StaffUsers");
    }
}
