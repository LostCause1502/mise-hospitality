# mise — Hospitality talent marketplace

mise connects hospitality talent with independent cafés, restaurants, bakeries and food businesses.

## Backend: Node.js, Express and SQLite

### Requirements
- Node.js 20+
- npm

### Start locally
```bash
npm install
cp .env.example .env
```
Set `JWT_SECRET` in `.env` to a unique random string of at least 32 characters, then run:

```bash
npm run dev
```

Open http://localhost:3000. The API health check is http://localhost:3000/api/health. SQLite creates `data/mise.sqlite` automatically.

### API overview
All request and response bodies are JSON. Authenticated routes require `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | /api/health | Public | Health check |
| POST | /api/auth/register | Public | Create candidate or owner account |
| POST | /api/auth/login | Public | Sign in |
| GET | /api/me | Signed in | Current account |
| GET | /api/businesses | Public | List active businesses |
| POST | /api/businesses | Owner | Create a business |
| PATCH | /api/businesses/:id | Owning owner | Update business |
| GET | /api/jobs | Public | Browse open roles; supports q and location |
| POST | /api/jobs | Owner | Publish a role for an owned business |
| PATCH | /api/jobs/:id/status | Owning owner | Open or close a role |
| POST | /api/jobs/:id/applications | Candidate | Apply to an open role |
| GET | /api/applications/mine | Candidate | Candidate's applications |
| GET | /api/owner/applications | Owner | Applications to owner's roles |
| PATCH | /api/owner/applications/:id | Owning owner | Update application pipeline status |

### Example registration
```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Aanya Sharma","email":"aanya@example.com","password":"change-this-password","role":"candidate"}'
```

## Data model
- users: candidate/owner roles and hashed passwords
- businesses: owner-owned profiles; verification flag reserved for a future review workflow
- jobs: salary range, category, employment type, skills and open/closed status
- applications: unique candidate/job pair and hiring pipeline status
- saved_businesses: reserved relationship table

## Security and production notes
- Passwords are hashed with bcrypt; API access uses signed, expiring JWTs.
- Owner routes enforce ownership at the database query level; candidate and owner routes are role-gated.
- Input sizes, payload size, authentication rate and API request rate are limited; Helmet and CORS are enabled.
- SQLite is suitable for local development and a single-instance pilot. For multi-instance production, migrate to managed PostgreSQL and add automated backups.
- Resume links are accepted as HTTPS URLs only. This MVP does not upload or securely store resume files. Do not store sensitive applicant documents in public links.
- No email verification, password reset, refresh-token rotation, account deletion workflow, audit log, moderation queue, verified-business process, or automated notifications yet.
- The current browser UI is still the original localStorage demo. The API is implemented and documented, but the existing UI has not yet been wired to authenticate against it. Do not enter real applicant data into the demo UI.
- Before public launch, add TLS, secret management, managed database, private object storage, retention/consent controls, monitoring, backups, and a security review.

## Frontend prototype
The original static UI remains available at the root and can still be opened as a localStorage demo. Backend integration is the next frontend milestone.
