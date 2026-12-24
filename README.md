# Candidate Assessment Platform

Web application for online candidate assessment (Technical, SQL and Aptitude sections).

## Layout

| Path | What |
| --- | --- |
| `src/backend/CandidateAssessment.Api` | ASP.NET Core 11 Web API (candidate + staff endpoints) |
| `src/backend/CandidateAssessment.Domain` | Entities and enums, no dependencies |
| `src/backend/CandidateAssessment.Infrastructure` | EF Core DbContext, migrations, background jobs |
| `src/frontend` | React + TypeScript (Vite): candidate and staff portals |
| `tests/CandidateAssessment.Tests` | xUnit tests |
| `database` | Seed data and the one-time question import |
| `docs` | Notes that live with the code |

## Prerequisites

- .NET 11 SDK
- Node.js 20+
- SQL Server (local instance or the existing server, new database `CandidateAssessment`)

## First run

```powershell
# backend
dotnet restore
dotnet tool install --global dotnet-ef
dotnet ef database update -p src/backend/CandidateAssessment.Infrastructure -s src/backend/CandidateAssessment.Api
dotnet user-secrets set "Bootstrap:SuperAdmin:Username" "superadmin" --project src/backend/CandidateAssessment.Api
dotnet user-secrets set "Bootstrap:SuperAdmin:Password" "<at least 12 characters>" --project src/backend/CandidateAssessment.Api
dotnet run --project src/backend/CandidateAssessment.Api     # https://localhost:7180/swagger

# frontend (second terminal)
cd src/frontend
npm install
npm run dev                                                 # http://localhost:5173
```

Set the connection string in `src/backend/CandidateAssessment.Api/appsettings.Development.json`
or with `dotnet user-secrets` (preferred; never commit real credentials).

In VS Code, open `CandidateAssessment.code-workspace` (File > Open Workspace from File). It holds the settings, recommended extensions, build/test tasks and debug configurations.

## First sign-in

On start-up the API creates the first super admin from `Bootstrap:SuperAdmin` (user secrets) if the
database has no staff accounts yet. Sign in at http://localhost:5173/staff with that username and password.

## API

All endpoints are under `/api/v1`, grouped by feature in `src/backend/CandidateAssessment.Api/Features`.
Candidate and staff sessions are separate HttpOnly cookies; roles are checked on every staff endpoint.
A background job closes sections whose time has run out and expires unused access codes every 30 seconds.

Staff accounts: a super admin manages accounts and roles under "Staff accounts" (`/staff/users`). Creating,
editing or resetting an account asks for the super admin's own password. Deactivating an account or changing
its roles takes effect on that person's next request. The last active super admin cannot be removed. Anyone
signed in as staff can change their own password from the sidebar.

Candidate report: "Candidate report" on an attempt (Admin) downloads a one-page PDF
(`GET /staff/attempts/{id}/report.pdf`). Times are shown in `Reports:TimeZone` (default `Asia/Kolkata`).

## Sharing a test link from VS Code

For the full step-by-step guide (start order, checks, stopping and troubleshooting), see
[docs/hosting.md](docs/hosting.md).

Testers can use the app running on this PC through a VS Code forwarded port (a dev tunnel). Only the frontend
port is shared: it passes `/api` calls to the API, so the API and the database stay private.

1. Start the API: `dotnet run --project src/backend/CandidateAssessment.Api --urls "https://localhost:7180"`.
2. In `src/frontend`, run `npm run share`. It builds the app and serves it on http://localhost:4173.
3. In VS Code, open the **Ports** panel, choose **Forward a Port** and enter `4173`. Sign in with GitHub or
   Microsoft if asked.
4. Right-click the port, choose **Port Visibility → Public**, then copy the **Forwarded Address**. Testers open
   `<address>/candidate` and `<address>/staff`.

Without VS Code, use cloudflared instead (open source, no account needed):
`cloudflared tunnel --no-autoupdate --url http://localhost:4173`. Install it with
`winget install --id Cloudflare.cloudflared`. The `https://….trycloudflare.com` address it prints is new each
time it starts. Press Ctrl+C to stop sharing.

Anyone with a Public link can reach the app, and it uses the real database. Share it only with testers, give
them their own test accounts, and stop forwarding the port after testing. The link only works while this PC,
VS Code, the API and `npm run share` are running. `vite.config.ts` allows `*.devtunnels.ms` and `*.trycloudflare.com` host names. Add
others there if you use a different tunnel.

## Licences

Every library is open source under MIT, Apache-2.0, ISC or BSD. PDFsharp-MigraDoc is pinned to `6.2.4`, the
last MIT release, because 6.5 and later are AGPL-3.0. Do not upgrade it without checking. Two parts are free
but not open source: SQL Server itself, and `Microsoft.Data.SqlClient.SNI.runtime`, the native network
library that comes with the SQL Server driver.

## Frontend sample data

The frontend can also run on sample data kept in the browser (`src/frontend/src/api/mock`), without the API.
`src/frontend/.env.local` chooses: `VITE_USE_MOCKS=false` uses the real API; delete the file (or set it to
`true`) for sample data. Restart `npm run dev` after changing it.

In sample mode:
- Candidate: http://localhost:5173/candidate, mobile `9000000001`, code `DEMO2345`
- Staff: http://localhost:5173/staff, users `superadmin`, `hr`, `author`, `interviewer` (any password)
- "Reset sample data" in the yellow banner starts again.
