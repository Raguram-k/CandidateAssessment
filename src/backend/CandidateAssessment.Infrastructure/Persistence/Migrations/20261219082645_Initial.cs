using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace CandidateAssessment.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261219082645_Initial : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "Languages",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Code = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                Name = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Languages", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Sections",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Code = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                Name = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                TimeLimitSeconds = table.Column<int>(type: "int", nullable: false),
                RequiresLanguage = table.Column<bool>(type: "bit", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Sections", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Settings",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Key = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                Value = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Settings", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "StaffUsers",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Username = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                DisplayName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                PasswordHash = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                Lockout_FailedCount = table.Column<int>(type: "int", nullable: false),
                Lockout_LockedUntil = table.Column<DateTime>(type: "datetime2", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StaffUsers", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "QuestionSets",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                SectionId = table.Column<long>(type: "bigint", nullable: false),
                LanguageId = table.Column<long>(type: "bigint", nullable: true),
                SetCode = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_QuestionSets", x => x.Id);
                table.ForeignKey(
                    name: "FK_QuestionSets_Languages_LanguageId",
                    column: x => x.LanguageId,
                    principalTable: "Languages",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_QuestionSets_Sections_SectionId",
                    column: x => x.SectionId,
                    principalTable: "Sections",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "AuditLogs",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                ActorId = table.Column<long>(type: "bigint", nullable: true),
                Action = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                EntityName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                EntityId = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                BeforeJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                AfterJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AuditLogs", x => x.Id);
                table.ForeignKey(
                    name: "FK_AuditLogs_StaffUsers_ActorId",
                    column: x => x.ActorId,
                    principalTable: "StaffUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "Candidates",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                Phone = table.Column<string>(type: "nchar(10)", fixedLength: true, maxLength: 10, nullable: false),
                Email = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: true),
                CreatedById = table.Column<long>(type: "bigint", nullable: false),
                Lockout_FailedCount = table.Column<int>(type: "int", nullable: false),
                Lockout_LockedUntil = table.Column<DateTime>(type: "datetime2", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Candidates", x => x.Id);
                table.ForeignKey(
                    name: "FK_Candidates_StaffUsers_CreatedById",
                    column: x => x.CreatedById,
                    principalTable: "StaffUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "StaffUserRoles",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                StaffUserId = table.Column<long>(type: "bigint", nullable: false),
                Role = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StaffUserRoles", x => x.Id);
                table.ForeignKey(
                    name: "FK_StaffUserRoles_StaffUsers_StaffUserId",
                    column: x => x.StaffUserId,
                    principalTable: "StaffUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "Attempts",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                CandidateId = table.Column<long>(type: "bigint", nullable: false),
                AttemptNo = table.Column<int>(type: "int", nullable: false),
                Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                AccessCodeHash = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                CodeExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ResumeCount = table.Column<int>(type: "int", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Attempts", x => x.Id);
                table.ForeignKey(
                    name: "FK_Attempts_Candidates_CandidateId",
                    column: x => x.CandidateId,
                    principalTable: "Candidates",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "AttemptSections",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                AttemptId = table.Column<long>(type: "bigint", nullable: false),
                SectionId = table.Column<long>(type: "bigint", nullable: false),
                LanguageId = table.Column<long>(type: "bigint", nullable: true),
                QuestionSetId = table.Column<long>(type: "bigint", nullable: false),
                StartedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                DeadlineAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                FinishedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                CloseReason = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                Score = table.Column<int>(type: "int", nullable: true),
                MaxScore = table.Column<int>(type: "int", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AttemptSections", x => x.Id);
                table.ForeignKey(
                    name: "FK_AttemptSections_Attempts_AttemptId",
                    column: x => x.AttemptId,
                    principalTable: "Attempts",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_AttemptSections_Languages_LanguageId",
                    column: x => x.LanguageId,
                    principalTable: "Languages",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_AttemptSections_QuestionSets_QuestionSetId",
                    column: x => x.QuestionSetId,
                    principalTable: "QuestionSets",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_AttemptSections_Sections_SectionId",
                    column: x => x.SectionId,
                    principalTable: "Sections",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "InterviewFeedbacks",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                AttemptId = table.Column<long>(type: "bigint", nullable: false),
                RoundNo = table.Column<int>(type: "int", nullable: false),
                InterviewerId = table.Column<long>(type: "bigint", nullable: false),
                Comment = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                Rating = table.Column<int>(type: "int", nullable: true),
                Outcome = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_InterviewFeedbacks", x => x.Id);
                table.CheckConstraint("CK_InterviewFeedback_Rating", "[Rating] IS NULL OR [Rating] BETWEEN 1 AND 5");
                table.CheckConstraint("CK_InterviewFeedback_RoundNo", "[RoundNo] BETWEEN 1 AND 3");
                table.ForeignKey(
                    name: "FK_InterviewFeedbacks_Attempts_AttemptId",
                    column: x => x.AttemptId,
                    principalTable: "Attempts",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_InterviewFeedbacks_StaffUsers_InterviewerId",
                    column: x => x.InterviewerId,
                    principalTable: "StaffUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "StatusChanges",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                AttemptId = table.Column<long>(type: "bigint", nullable: false),
                FromStatus = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                ToStatus = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                Reason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                ChangedById = table.Column<long>(type: "bigint", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_StatusChanges", x => x.Id);
                table.ForeignKey(
                    name: "FK_StatusChanges_Attempts_AttemptId",
                    column: x => x.AttemptId,
                    principalTable: "Attempts",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_StatusChanges_StaffUsers_ChangedById",
                    column: x => x.ChangedById,
                    principalTable: "StaffUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "ProctorEvents",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                AttemptSectionId = table.Column<long>(type: "bigint", nullable: false),
                Type = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                OccurredAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                Detail = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProctorEvents", x => x.Id);
                table.ForeignKey(
                    name: "FK_ProctorEvents_AttemptSections_AttemptSectionId",
                    column: x => x.AttemptSectionId,
                    principalTable: "AttemptSections",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "AttemptQuestions",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                AttemptSectionId = table.Column<long>(type: "bigint", nullable: false),
                QuestionVersionId = table.Column<long>(type: "bigint", nullable: false),
                Position = table.Column<int>(type: "int", nullable: false),
                OptionOrder = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AttemptQuestions", x => x.Id);
                table.ForeignKey(
                    name: "FK_AttemptQuestions_AttemptSections_AttemptSectionId",
                    column: x => x.AttemptSectionId,
                    principalTable: "AttemptSections",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "QuestionOptions",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                QuestionVersionId = table.Column<long>(type: "bigint", nullable: false),
                Label = table.Column<string>(type: "nvarchar(1)", maxLength: 1, nullable: false),
                Text = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                IsCorrect = table.Column<bool>(type: "bit", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_QuestionOptions", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Responses",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                AttemptQuestionId = table.Column<long>(type: "bigint", nullable: false),
                QuestionOptionId = table.Column<long>(type: "bigint", nullable: false),
                AnsweredAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Responses", x => x.Id);
                table.ForeignKey(
                    name: "FK_Responses_AttemptQuestions_AttemptQuestionId",
                    column: x => x.AttemptQuestionId,
                    principalTable: "AttemptQuestions",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Responses_QuestionOptions_QuestionOptionId",
                    column: x => x.QuestionOptionId,
                    principalTable: "QuestionOptions",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "Questions",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                QuestionSetId = table.Column<long>(type: "bigint", nullable: false),
                QuestionNo = table.Column<int>(type: "int", nullable: false),
                CurrentVersionId = table.Column<long>(type: "bigint", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Questions", x => x.Id);
                table.ForeignKey(
                    name: "FK_Questions_QuestionSets_QuestionSetId",
                    column: x => x.QuestionSetId,
                    principalTable: "QuestionSets",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "QuestionVersions",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                QuestionId = table.Column<long>(type: "bigint", nullable: false),
                VersionNo = table.Column<int>(type: "int", nullable: false),
                Text = table.Column<string>(type: "nvarchar(max)", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_QuestionVersions", x => x.Id);
                table.ForeignKey(
                    name: "FK_QuestionVersions_Questions_QuestionId",
                    column: x => x.QuestionId,
                    principalTable: "Questions",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.InsertData(
            table: "Languages",
            columns: new[] { "Id", "Code", "CreatedAt", "Name" },
            values: new object[,]
            {
                { 1L, "JAVA", new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc), "Java" },
                { 2L, "PY", new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc), "Python" },
                { 3L, "JS", new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc), "JavaScript" },
                { 4L, "C", new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc), "C" },
                { 5L, "CPP", new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc), "C++" }
            });

        migrationBuilder.InsertData(
            table: "Sections",
            columns: new[] { "Id", "Code", "CreatedAt", "Name", "RequiresLanguage", "TimeLimitSeconds" },
            values: new object[,]
            {
                { 1L, "TECH", new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc), "Technical", true, 1200 },
                { 2L, "SQL", new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc), "SQL", false, 1200 },
                { 3L, "APT", new DateTime(2026, 12, 19, 0, 0, 0, 0, DateTimeKind.Utc), "Aptitude", false, 1200 }
            });

        migrationBuilder.CreateIndex(
            name: "IX_AttemptQuestions_AttemptSectionId_Position",
            table: "AttemptQuestions",
            columns: new[] { "AttemptSectionId", "Position" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_AttemptQuestions_QuestionVersionId",
            table: "AttemptQuestions",
            column: "QuestionVersionId");

        migrationBuilder.CreateIndex(
            name: "IX_Attempts_CandidateId_AttemptNo",
            table: "Attempts",
            columns: new[] { "CandidateId", "AttemptNo" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Attempts_Status",
            table: "Attempts",
            column: "Status");

        migrationBuilder.CreateIndex(
            name: "IX_AttemptSections_AttemptId_SectionId",
            table: "AttemptSections",
            columns: new[] { "AttemptId", "SectionId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_AttemptSections_LanguageId",
            table: "AttemptSections",
            column: "LanguageId");

        migrationBuilder.CreateIndex(
            name: "IX_AttemptSections_QuestionSetId",
            table: "AttemptSections",
            column: "QuestionSetId");

        migrationBuilder.CreateIndex(
            name: "IX_AttemptSections_SectionId",
            table: "AttemptSections",
            column: "SectionId");

        migrationBuilder.CreateIndex(
            name: "IX_AttemptSections_Status_DeadlineAt",
            table: "AttemptSections",
            columns: new[] { "Status", "DeadlineAt" });

        migrationBuilder.CreateIndex(
            name: "IX_AuditLogs_ActorId",
            table: "AuditLogs",
            column: "ActorId");

        migrationBuilder.CreateIndex(
            name: "IX_AuditLogs_CreatedAt",
            table: "AuditLogs",
            column: "CreatedAt");

        migrationBuilder.CreateIndex(
            name: "IX_AuditLogs_EntityName_EntityId",
            table: "AuditLogs",
            columns: new[] { "EntityName", "EntityId" });

        migrationBuilder.CreateIndex(
            name: "IX_Candidates_CreatedById",
            table: "Candidates",
            column: "CreatedById");

        migrationBuilder.CreateIndex(
            name: "IX_Candidates_Name",
            table: "Candidates",
            column: "Name");

        migrationBuilder.CreateIndex(
            name: "IX_Candidates_Phone",
            table: "Candidates",
            column: "Phone",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_InterviewFeedbacks_AttemptId_RoundNo",
            table: "InterviewFeedbacks",
            columns: new[] { "AttemptId", "RoundNo" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_InterviewFeedbacks_InterviewerId",
            table: "InterviewFeedbacks",
            column: "InterviewerId");

        migrationBuilder.CreateIndex(
            name: "IX_Languages_Code",
            table: "Languages",
            column: "Code",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_ProctorEvents_AttemptSectionId_Type",
            table: "ProctorEvents",
            columns: new[] { "AttemptSectionId", "Type" });

        migrationBuilder.CreateIndex(
            name: "IX_QuestionOptions_QuestionVersionId_Label",
            table: "QuestionOptions",
            columns: new[] { "QuestionVersionId", "Label" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "UX_QuestionOption_OneCorrect",
            table: "QuestionOptions",
            column: "QuestionVersionId",
            unique: true,
            filter: "[IsCorrect] = 1");

        migrationBuilder.CreateIndex(
            name: "IX_Questions_CurrentVersionId",
            table: "Questions",
            column: "CurrentVersionId");

        migrationBuilder.CreateIndex(
            name: "IX_Questions_QuestionSetId_QuestionNo",
            table: "Questions",
            columns: new[] { "QuestionSetId", "QuestionNo" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_QuestionSets_LanguageId",
            table: "QuestionSets",
            column: "LanguageId");

        migrationBuilder.CreateIndex(
            name: "IX_QuestionSets_SectionId_LanguageId_SetCode",
            table: "QuestionSets",
            columns: new[] { "SectionId", "LanguageId", "SetCode" },
            unique: true,
            filter: "[LanguageId] IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_QuestionVersions_QuestionId_VersionNo",
            table: "QuestionVersions",
            columns: new[] { "QuestionId", "VersionNo" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Responses_AttemptQuestionId",
            table: "Responses",
            column: "AttemptQuestionId",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Responses_QuestionOptionId",
            table: "Responses",
            column: "QuestionOptionId");

        migrationBuilder.CreateIndex(
            name: "IX_Sections_Code",
            table: "Sections",
            column: "Code",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Settings_Key",
            table: "Settings",
            column: "Key",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_StaffUserRoles_StaffUserId_Role",
            table: "StaffUserRoles",
            columns: new[] { "StaffUserId", "Role" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_StaffUsers_Username",
            table: "StaffUsers",
            column: "Username",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_StatusChanges_AttemptId",
            table: "StatusChanges",
            column: "AttemptId");

        migrationBuilder.CreateIndex(
            name: "IX_StatusChanges_ChangedById",
            table: "StatusChanges",
            column: "ChangedById");

        migrationBuilder.AddForeignKey(
            name: "FK_AttemptQuestions_QuestionVersions_QuestionVersionId",
            table: "AttemptQuestions",
            column: "QuestionVersionId",
            principalTable: "QuestionVersions",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);

        migrationBuilder.AddForeignKey(
            name: "FK_QuestionOptions_QuestionVersions_QuestionVersionId",
            table: "QuestionOptions",
            column: "QuestionVersionId",
            principalTable: "QuestionVersions",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);

        migrationBuilder.AddForeignKey(
            name: "FK_Questions_QuestionVersions_CurrentVersionId",
            table: "Questions",
            column: "CurrentVersionId",
            principalTable: "QuestionVersions",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_Questions_QuestionVersions_CurrentVersionId",
            table: "Questions");

        migrationBuilder.DropTable(
            name: "AuditLogs");

        migrationBuilder.DropTable(
            name: "InterviewFeedbacks");

        migrationBuilder.DropTable(
            name: "ProctorEvents");

        migrationBuilder.DropTable(
            name: "Responses");

        migrationBuilder.DropTable(
            name: "Settings");

        migrationBuilder.DropTable(
            name: "StaffUserRoles");

        migrationBuilder.DropTable(
            name: "StatusChanges");

        migrationBuilder.DropTable(
            name: "AttemptQuestions");

        migrationBuilder.DropTable(
            name: "QuestionOptions");

        migrationBuilder.DropTable(
            name: "AttemptSections");

        migrationBuilder.DropTable(
            name: "Attempts");

        migrationBuilder.DropTable(
            name: "Candidates");

        migrationBuilder.DropTable(
            name: "StaffUsers");

        migrationBuilder.DropTable(
            name: "QuestionVersions");

        migrationBuilder.DropTable(
            name: "Questions");

        migrationBuilder.DropTable(
            name: "QuestionSets");

        migrationBuilder.DropTable(
            name: "Languages");

        migrationBuilder.DropTable(
            name: "Sections");
    }
}
