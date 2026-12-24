using System.Text.Json.Serialization;
using CandidateAssessment.Api.Common;
using CandidateAssessment.Api.Features.Attempts;
using CandidateAssessment.Api.Features.Audit;
using CandidateAssessment.Api.Features.Auth;
using CandidateAssessment.Api.Features.Candidates;
using CandidateAssessment.Api.Features.Feedback;
using CandidateAssessment.Api.Features.Proctoring;
using CandidateAssessment.Api.Features.QuestionBank;
using CandidateAssessment.Api.Features.Reports;
using CandidateAssessment.Api.Features.Staff;
using CandidateAssessment.Api.Features.TestEngine;
using CandidateAssessment.Infrastructure;
using CandidateAssessment.Infrastructure.Persistence;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddAppAuth(builder.Environment);

builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.Never;
});
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ErrorHandler>();
builder.Services.AddHealthChecks().AddDbContextCheck<AppDbContext>();

builder.Services.AddCors(o => o.AddPolicy("frontend", p => p
    .WithOrigins(builder.Configuration.GetSection("Frontend:Origins").Get<string[]>() ?? [])
    .AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

var app = builder.Build();

app.UseExceptionHandler();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseHsts();
}

app.UseHttpsRedirection();
app.UseCors("frontend");
app.UseAuthentication();
app.UseAuthorization();

app.MapHealthChecks("/health");

var api = app.MapGroup("/api/v1");
var candidate = api.MapGroup("/candidate").WithTags("Candidate");
var staff = api.MapGroup("/staff").WithTags("Staff");

candidate.MapAuth(staff);
candidate.MapTestEngine();
candidate.MapProctoring();
candidate.MapCandidateOwnProfile();
staff.MapCandidates();
staff.MapAttempts();
staff.MapFeedback();
staff.MapQuestionBank();
staff.MapReports();
staff.MapAudit();
staff.MapStaffUsers();
staff.MapProfile();
staff.MapStaffCandidateProfile();
staff.MapCandidateCv();

// A new database gets its first super admin from configuration (Bootstrap:SuperAdmin), so someone can sign in.
using (var scope = app.Services.CreateScope())
    await scope.ServiceProvider.GetRequiredService<InitialSuperAdmin>().EnsureAsync();

app.Run();

public partial class Program;
