# Hosting the app for testers

This is how the app is shared with testers today. It runs on one Windows PC and is published through a free
Cloudflare quick tunnel. Testers get a public `https://….trycloudflare.com` address. Nothing is installed on a
server and nothing costs money.

```
Tester's browser
      │  https://<random-name>.trycloudflare.com
      ▼
Cloudflare quick tunnel (cloudflared on this PC)
      │  http://localhost:4173
      ▼
Frontend: production build served by `vite preview` (port 4173)
      │  /api/* is passed on to the API
      ▼
API: ASP.NET Core (https://localhost:7180)
      │
      ▼
SQL Server: database CandidateAssessment (this PC)
```

Only port 4173 is published. The API and the database are reachable only from this PC.

## What you need

All of these are free. Every tool except SQL Server is open source.

| Tool | Check it with | Get it |
| --- | --- | --- |
| .NET 11 SDK | `dotnet --version` | https://dotnet.microsoft.com/download |
| Node.js 20+ | `node --version` | https://nodejs.org |
| SQL Server (Express or Developer) | SQL Server Management Studio or `sqlcmd` | https://www.microsoft.com/sql-server |
| cloudflared | `cloudflared --version` | `winget install --id Cloudflare.cloudflared` |

The first time on a new PC, do these as well:

- Follow **First run** in the [README](../README.md): restore packages, create the database and set the super admin
  in user secrets.
- Trust the local HTTPS certificate once: `dotnet dev-certs https --trust`.

If `cloudflared` is not found right after installing it, open a new terminal or use its full path,
`"C:\Program Files (x86)\cloudflared\cloudflared.exe"`.

## Start hosting

Use three terminals and leave each one running. Start them in this order.

### 1. Start the API

From the repository root:

```powershell
dotnet run --project src/backend/CandidateAssessment.Api --urls "https://localhost:7180;http://localhost:5180"
```

Wait for `Now listening on: https://localhost:7180`. The frontend expects the API on 7180, as set in
`src/frontend/vite.config.ts`, so keep that port.

### 2. Build and serve the frontend

```powershell
cd src/frontend
npm install          # first time, or after package changes
npm run share
```

`npm run share` builds the production version and serves it on http://localhost:4173. Open that address on
this PC and check that you can sign in before you go on.

> `src/frontend/.env.local` must contain `VITE_USE_MOCKS=false`. If the file is missing or says anything else,
> the build uses in-browser sample data instead of the real API, and nothing testers do is saved.

### 3. Open the tunnel

```powershell
cloudflared tunnel --no-autoupdate --url http://localhost:4173
```

After a few seconds it prints a box with the public address:

```
Your quick Tunnel has been created! Visit it at:
https://<random-name>.trycloudflare.com
```

Wait about 10 to 20 seconds the first time, while the address becomes known to the internet. Then open it.

## Share the links

| Who | Link |
| --- | --- |
| Candidates | `https://<random-name>.trycloudflare.com/candidate` |
| Staff | `https://<random-name>.trycloudflare.com/staff` |

Candidates sign in with their mobile number and the access code from staff. Staff sign in with their own
accounts. Create a separate account for each tester under **Staff accounts**, and never share the super admin
password.

## Before the test: check it works

1. Open the tunnel address on another device, such as a phone using mobile data, and sign in as staff.
2. In **Question bank**, check that every section has questions. The dashboard warns when a section can't be
   served. If the bank is empty, candidates can open a test, but there is nothing to answer or save.
3. Register a test candidate, take the test end to end, and check that the result appears in **Results report**.

## While testers are using it

- Keep the PC on, awake and online. Set **Settings → System → Power → Screen and sleep** to *Never* while
  plugged in, or the link stops when the PC sleeps.
- Keep all three terminals open. Closing one stops that part.
- Testers use the real database, so their work is saved as normal.

## Stop hosting

Press **Ctrl+C** in each terminal, tunnel first. The address stops working as soon as the tunnel stops. A
quick tunnel gets a **new address every time** it starts, so the old link never works again and you must send
the new one.

## Updating the app while hosting

After changing frontend code, stop `npm run share` with Ctrl+C and run it again to rebuild. The tunnel can keep
running because it still points at port 4173, so the address stays the same.

After changing backend code, stop the API and start it again with step 1.

## Troubleshooting

| What you see | Cause | Fix |
| --- | --- | --- |
| The address doesn't open, or "server not found" | The tunnel stopped or is new and not known yet | Check the cloudflared terminal. Wait 20 seconds, or start the tunnel again and share the new address. |
| cloudflared repeats `Unauthorized: Tunnel not found` | The quick tunnel expired | Stop it with Ctrl+C and start it again (step 3). |
| Cloudflare page "Bad gateway" (502) | Nothing is running on port 4173 | Start `npm run share` (step 2). |
| "Blocked request. This host is not allowed" | The tunnel's domain isn't allowed in `vite.config.ts` | Add the domain to `tunnelHosts` in `src/frontend/vite.config.ts`. `*.trycloudflare.com` and `*.devtunnels.ms` are already allowed. |
| The page loads, but sign-in fails or requests error | The API isn't running, or it isn't on 7180 | Start the API with step 1. |
| Port 4173 is already in use | An earlier `npm run share` is still running | Close the old terminal, or end the old `node` process in Task Manager. |
| Tests finish but no results are saved | The question bank is empty, or the build uses sample data | Import questions in **Question bank**. Set `VITE_USE_MOCKS=false` in `.env.local` and rerun step 2. |

## Safety notes

- Anyone who has the address can open the app. Share it only with testers, and stop the tunnel when testing ends.
- Quick tunnels are meant for testing. They have no uptime guarantee and can drop at any time.
- For permanent hosting, put the API and the built frontend on a server or cloud host with a fixed domain,
  instead of this PC.

## Alternative: VS Code port forwarding

Instead of cloudflared you can forward port 4173 from VS Code: **Ports** panel → **Forward a Port** → `4173`,
then set **Port Visibility → Public**. This needs a GitHub or Microsoft sign-in. See
**Sharing a test link from VS Code** in the [README](../README.md).
