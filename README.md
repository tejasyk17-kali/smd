# Smart Blood Donor

A beginner-friendly classroom demo built with HTML, CSS, JavaScript, Express, and SQLite. Use fictional information only. This is not a real donor-matching or medical service.

## Requirements

- Node.js 22.13 or newer (includes the built-in SQLite module; npm is included)
- npm (included with Node.js)

## Install and run locally

1. Install Node.js 22.13 or newer from <https://nodejs.org/> if it is not already installed, then open a terminal in this project folder.
2. Install the dependencies:

   ```sh
   npm install
   ```

3. Optionally copy `.env.example` to `.env` (PowerShell: `Copy-Item .env.example .env`). The app uses the sample port and database path when no `.env` is present. The SQLite database and its tables are created automatically when the server starts, and the fictional sample donors are inserted automatically.
4. Start the website and API:

   ```sh
   npm start
   ```

5. Open <http://127.0.0.1:3000> in a browser. Keep the terminal open while using the site. Press `Ctrl+C` to stop the server.

The database file is `database/smart-blood-donor.sqlite` by default. Node.js creates and updates this SQLite file directly; no separate database server is needed. It contains demo donor registrations and blood requests, and is ignored by Git. Change `DATABASE_PATH` in the server-only `.env` file to store it elsewhere.

## API

- `GET /api/health` — local server status.
- `GET /api/donors?bloodGroup=O%2B&area=Northside` — searches available donors. Only display name, blood group, and general area are returned; unavailable profiles are excluded.
- `POST /api/donors` — creates a demo profile. JSON fields: `displayName`, `bloodGroup`, `area`, `available`.
- `POST /api/requests` — saves a demo request. JSON fields: `bloodGroup`, `area`, `urgency` (`routine`, `soon`, or `urgent`). The response includes available demo matches for the same selected group and area.
- `GET /api/requests` — returns up to 100 recent request records and is restricted to an administrator token. It is disabled until `ADMIN_API_TOKEN` is configured in the server's `.env`.

The request-history endpoint requires an `Authorization: Bearer <token>` header. Generate a random token with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set the generated value as `ADMIN_API_TOKEN` in `.env`, restart the server, and keep the token out of frontend files and source control. For example, from PowerShell:

```powershell
Invoke-RestMethod -Uri http://127.0.0.1:3000/api/requests -Headers @{ Authorization = "Bearer YOUR_TOKEN" }
```

Donor search intentionally exposes only available profiles and the minimum fields needed for demo filtering. Request records are never returned by public endpoints. The server binds to `127.0.0.1` and is intended for local classroom use, not public deployment.

## Privacy and safety

Use made-up display names and broad area names only. Do not enter phone numbers, exact addresses, patient names, or sensitive health information. The API rejects extra fields and the database stores only the demo profile fields or the request's blood group, general area, and urgency. Data is saved to a local SQLite file on the computer running the server; it is not sent to a hospital, blood bank, or donor.

For a real blood need, contact a hospital or blood bank. Healthcare professionals must confirm donor eligibility and compatibility. The demo does not confirm either.

## Run tests

```sh
npm test
```
