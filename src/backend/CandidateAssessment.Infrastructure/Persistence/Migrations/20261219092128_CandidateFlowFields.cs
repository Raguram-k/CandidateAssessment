using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CandidateAssessment.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261219092128_CandidateFlowFields : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AlterColumn<long>(
            name: "QuestionOptionId",
            table: "Responses",
            type: "bigint",
            nullable: true,
            oldClrType: typeof(long),
            oldType: "bigint");

        migrationBuilder.AddColumn<string>(
            name: "InterviewerName",
            table: "InterviewFeedbacks",
            type: "nvarchar(100)",
            maxLength: 100,
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<DateTime>(
            name: "InstructionsAcceptedAt",
            table: "Attempts",
            type: "datetime2",
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "InterviewerName",
            table: "InterviewFeedbacks");

        migrationBuilder.DropColumn(
            name: "InstructionsAcceptedAt",
            table: "Attempts");

        migrationBuilder.AlterColumn<long>(
            name: "QuestionOptionId",
            table: "Responses",
            type: "bigint",
            nullable: false,
            defaultValue: 0L,
            oldClrType: typeof(long),
            oldType: "bigint",
            oldNullable: true);
    }
}
