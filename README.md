# mise — Hospitality talent marketplace (MVP)

A lightweight, responsive MVP concept for connecting hospitality talent with independent cafés and food businesses.

## Included in this first release

### Candidate experience
- Discover hospitality roles and filter by keyword, location and employment type.
- View role, café, salary, experience and skill details.
- Submit an application with contact details and an optional resume URL.
- Save cafés to a shortlist.
- Track application status.

### Café owner experience
- Edit a demo business profile.
- Publish openings.
- View applications to owner-created roles.
- Move candidates to Reviewing or Shortlisted.
- Close openings.

## Run locally

No build step or package installation is required.

1. Clone this repository.
2. Open `index.html` in a modern browser.
3. The demo stores sample and user-created data in browser `localStorage`.

Or run a local static server:

```bash
python -m http.server 8000
```

Visit http://localhost:8000.

## MVP limitations — read before real use

This is a front-end validation prototype, not a production hiring platform:
- No real authentication or account separation.
- Data is stored in the current browser only.
- Resume upload is represented by an optional resume URL field; actual files are not uploaded.
- No server-side validation, email notifications, moderation or secure applicant data storage.
- Sample cafés and vacancies are illustrative demo content, not verified real openings.
- The candidate and owner interfaces share a demo workspace and are not isolated user roles.

Do not enter real applicant personal information into this prototype.

## Suggested production data model

- `profiles`: user identity, role (`candidate` or `owner`), contact and location.
- `businesses`: owner, name, type, location, cuisine, description and verification status.
- `jobs`: business, title, category, employment type, salary range, experience, description and status.
- `candidate_profiles`: skills, experience, availability and portfolio links.
- `applications`: job, candidate, private resume reference, note, status and timestamps.
- `saved_businesses`: candidate and business relationship.

## Next milestone

Add Supabase authentication, PostgreSQL persistence, private resume storage, row-level security, verified business accounts, candidate portfolios, consent and retention controls, and server-side application workflows.
