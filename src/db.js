const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");
const file = process.env.DATABASE_FILE || "./data/mise.sqlite";
const absolute = path.isAbsolute(file) ? file : path.join(process.cwd(), file);
fs.mkdirSync(path.dirname(absolute), { recursive: true });
const db = new Database(absolute);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('candidate','owner')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS businesses (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 location TEXT NOT NULL,
 business_type TEXT NOT NULL,
 cuisine TEXT NOT NULL DEFAULT '',
 about TEXT NOT NULL DEFAULT '',
 verified INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS jobs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 title TEXT NOT NULL,
 category TEXT NOT NULL,
 employment_type TEXT NOT NULL,
 salary_min INTEGER,
 salary_max INTEGER,
 currency TEXT NOT NULL DEFAULT 'INR',
 experience TEXT NOT NULL DEFAULT '',
 description TEXT NOT NULL,
 skills TEXT NOT NULL DEFAULT '[]',
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS applications (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
 candidate_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 note TEXT NOT NULL DEFAULT '',
 resume_url TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'applied' CHECK(status IN ('applied','reviewing','shortlisted','rejected','hired')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(job_id,candidate_id)
);
CREATE TABLE IF NOT EXISTS saved_businesses (
 candidate_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(candidate_id,business_id)
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_business ON jobs(business_id);
CREATE INDEX IF NOT EXISTS idx_applications_candidate ON applications(candidate_id);
`);
module.exports = db;
