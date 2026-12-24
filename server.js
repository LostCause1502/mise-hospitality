require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("node:path");
const fs = require("node:fs");
const db = require("./src/db");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
}
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:3000" }));
app.use(express.json({ limit: "32kb" }));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: "draft-7", legacyHeaders: false }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false });
const emailOk = value => typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) && value.length <= 254;
const required = (v, max = 160) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;
const clean = v => typeof v === "string" ? v.trim() : "";
const fail = (res, status, error) => res.status(status).json({ error });

function authenticate(req, res, next) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return fail(res, 401, "A valid bearer token is required.");
  }
}
const role = expected => (req, res, next) => req.user.role === expected ? next() : fail(res, 403, "This action is not available for your account role.");
function issueToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "12h", issuer: "mise-api", audience: "mise-client" });
}
function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.created_at };
}

app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "mise-api", time: new Date().toISOString() }));

app.post("/api/auth/register", authLimiter, (req, res) => {
  const { name, email, password, role: accountRole } = req.body || {};
  if (!required(name, 100) || !emailOk(email) || typeof password !== "string" || password.length < 10 || password.length > 128 || !["candidate", "owner"].includes(accountRole)) {
    return fail(res, 400, "Provide a name, valid email, password (10–128 characters), and role (candidate or owner).");
  }
  if (db.prepare("SELECT id FROM users WHERE email = ?").get(email.toLowerCase().trim())) return fail(res, 409, "An account with this email already exists.");
  const hash = bcrypt.hashSync(password, 12);
  const result = db.prepare("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)").run(clean(name), email.toLowerCase().trim(), hash, accountRole);
  const user = db.prepare("SELECT id,name,email,role,created_at FROM users WHERE id = ?").get(result.lastInsertRowid);
  res.status(201).json({ user: publicUser(user), token: issueToken(user) });
});

app.post("/api/auth/login", authLimiter, (req, res) => {
  const { email, password } = req.body || {};
  if (!emailOk(email) || typeof password !== "string") return fail(res, 400, "Email and password are required.");
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email.toLowerCase().trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) return fail(res, 401, "Email or password is incorrect.");
  res.json({ user: publicUser(user), token: issueToken(user) });
});

app.get("/api/me", authenticate, (req, res) => {
  const user = db.prepare("SELECT id,name,email,role,created_at FROM users WHERE id = ?").get(req.user.sub);
  if (!user) return fail(res, 401, "Account no longer exists.");
  res.json({ user: publicUser(user) });
});

app.get("/api/businesses", (_req, res) => {
  const rows = db.prepare("SELECT id,name,location,business_type,cuisine,about,verified,created_at FROM businesses WHERE status='active' ORDER BY created_at DESC").all();
  res.json({ businesses: rows });
});
app.post("/api/businesses", authenticate, role("owner"), (req, res) => {
  const { name, location, businessType, cuisine = "", about = "" } = req.body || {};
  if (!required(name, 120) || !required(location, 120) || !required(businessType, 50) || !["Cafe","Café","Restaurant","Bakery","Cloud kitchen","Other"].includes(businessType)) return fail(res, 400, "Business name, supported type and location are required.");
  const result = db.prepare("INSERT INTO businesses (owner_id,name,location,business_type,cuisine,about) VALUES (?,?,?,?,?,?)").run(req.user.sub, clean(name), clean(location), clean(businessType), clean(cuisine).slice(0,180), clean(about).slice(0,1500));
  res.status(201).json({ business: db.prepare("SELECT * FROM businesses WHERE id=?").get(result.lastInsertRowid) });
});
app.patch("/api/businesses/:id", authenticate, role("owner"), (req, res) => {
  const business = db.prepare("SELECT * FROM businesses WHERE id=? AND owner_id=?").get(Number(req.params.id), req.user.sub);
  if (!business) return fail(res, 404, "Business not found.");
  const name = req.body.name === undefined ? business.name : clean(req.body.name);
  const location = req.body.location === undefined ? business.location : clean(req.body.location);
  if (!required(name,120) || !required(location,120)) return fail(res,400,"Name and location are required.");
  db.prepare("UPDATE businesses SET name=?,location=?,cuisine=?,about=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(name,location,req.body.cuisine===undefined?business.cuisine:clean(req.body.cuisine).slice(0,180),req.body.about===undefined?business.about:clean(req.body.about).slice(0,1500),business.id);
  res.json({ business: db.prepare("SELECT * FROM businesses WHERE id=?").get(business.id) });
});

app.get("/api/jobs", (req, res) => {
  const q = clean(req.query.q).slice(0,100);
  const location = clean(req.query.location).slice(0,120);
  const rows = db.prepare(`SELECT j.id,j.business_id,j.title,j.category,j.employment_type,j.salary_min,j.salary_max,j.currency,j.experience,j.description,j.skills,j.status,j.created_at,b.name AS business_name,b.location,b.cuisine
    FROM jobs j JOIN businesses b ON b.id=j.business_id
    WHERE j.status='open' AND b.status='active'
    AND (?='' OR j.title LIKE '%'||?||'%' OR j.category LIKE '%'||?||'%' OR b.name LIKE '%'||?||'%')
    AND (?='' OR b.location LIKE '%'||?||'%') ORDER BY j.created_at DESC`).all(q,q,q,q,location,location);
  res.json({ jobs: rows.map(r => ({ ...r, skills: JSON.parse(r.skills || "[]") })) });
});
app.post("/api/jobs", authenticate, role("owner"), (req, res) => {
  const { businessId, title, category, employmentType, salaryMin, salaryMax, experience = "", description, skills = [] } = req.body || {};
  const business = db.prepare("SELECT id FROM businesses WHERE id=? AND owner_id=? AND status='active'").get(Number(businessId), req.user.sub);
  if (!business) return fail(res, 404, "Owned business not found.");
  if (!required(title,120) || !required(category,60) || !["Full-time","Part-time","Weekend","Contract","Internship"].includes(employmentType) || !required(description,3000) || !Array.isArray(skills) || skills.length > 20 || !skills.every(s=>required(s,50))) return fail(res,400,"Check the role title, category, employment type, description and skills.");
  const min = salaryMin == null ? null : Number(salaryMin), max = salaryMax == null ? null : Number(salaryMax);
  if ((min !== null && (!Number.isInteger(min)||min<0||min>10000000)) || (max !== null && (!Number.isInteger(max)||max<0||max>10000000)) || (min !== null && max !== null && max < min)) return fail(res,400,"Salary values must be valid non-negative INR amounts.");
  const result = db.prepare("INSERT INTO jobs (business_id,title,category,employment_type,salary_min,salary_max,experience,description,skills) VALUES (?,?,?,?,?,?,?,?,?)").run(business.id,clean(title),clean(category),employmentType,min,max,clean(experience).slice(0,120),clean(description),JSON.stringify(skills.map(clean)));
  res.status(201).json({ job: db.prepare("SELECT * FROM jobs WHERE id=?").get(result.lastInsertRowid) });
});
app.patch("/api/jobs/:id/status", authenticate, role("owner"), (req,res) => {
  if (!["open","closed"].includes(req.body?.status)) return fail(res,400,"Status must be open or closed.");
  const result = db.prepare("UPDATE jobs SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND business_id IN (SELECT id FROM businesses WHERE owner_id=?)").run(req.body.status,Number(req.params.id),req.user.sub);
  if (!result.changes) return fail(res,404,"Role not found.");
  res.json({ success:true });
});

app.post("/api/jobs/:id/applications", authenticate, role("candidate"), (req,res) => {
  const { note = "", resumeUrl = "" } = req.body || {};
  if (!required(note,1500) && note !== "") return fail(res,400,"Application note is too long.");
  if (resumeUrl && (!required(resumeUrl,500) || !/^https:\/\//i.test(resumeUrl))) return fail(res,400,"Resume link must be a valid HTTPS URL.");
  const job = db.prepare("SELECT id FROM jobs WHERE id=? AND status='open'").get(Number(req.params.id));
  if (!job) return fail(res,404,"This role is no longer open.");
  try {
    const result = db.prepare("INSERT INTO applications (job_id,candidate_id,note,resume_url) VALUES (?,?,?,?)").run(job.id,req.user.sub,clean(note),clean(resumeUrl));
    res.status(201).json({ application: db.prepare("SELECT id,job_id,status,created_at FROM applications WHERE id=?").get(result.lastInsertRowid) });
  } catch (e) {
    if (String(e.code).includes("CONSTRAINT")) return fail(res,409,"You have already applied to this role.");
    throw e;
  }
});
app.get("/api/applications/mine", authenticate, role("candidate"), (req,res) => {
  const applications = db.prepare(`SELECT a.id,a.job_id,a.status,a.note,a.created_at,j.title,j.category,b.name AS business_name,b.location
    FROM applications a JOIN jobs j ON j.id=a.job_id JOIN businesses b ON b.id=j.business_id WHERE a.candidate_id=? ORDER BY a.created_at DESC`).all(req.user.sub);
  res.json({ applications });
});
app.get("/api/owner/applications", authenticate, role("owner"), (req,res) => {
  const applications = db.prepare(`SELECT a.id,a.status,a.note,a.created_at,a.resume_url,u.name AS candidate_name,u.email AS candidate_email,j.title AS job_title,b.name AS business_name
    FROM applications a JOIN users u ON u.id=a.candidate_id JOIN jobs j ON j.id=a.job_id JOIN businesses b ON b.id=j.business_id
    WHERE b.owner_id=? ORDER BY a.created_at DESC`).all(req.user.sub);
  res.json({ applications });
});
app.patch("/api/owner/applications/:id", authenticate, role("owner"), (req,res) => {
  if (!["reviewing","shortlisted","rejected","hired"].includes(req.body?.status)) return fail(res,400,"Unsupported application status.");
  const result = db.prepare("UPDATE applications SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND job_id IN (SELECT j.id FROM jobs j JOIN businesses b ON b.id=j.business_id WHERE b.owner_id=?)").run(req.body.status,Number(req.params.id),req.user.sub);
  if (!result.changes) return fail(res,404,"Application not found.");
  res.json({ success:true });
});
app.use("/api", (_req,res)=>fail(res,404,"API route not found."));
const publicDir = path.join(__dirname);
app.use(express.static(publicDir, { index: "index.html" }));
app.use((err,_req,res,_next)=>{ console.error(err); res.status(500).json({error:"An unexpected server error occurred."}); });

app.listen(PORT, () => console.log(`mise API listening on http://localhost:${PORT}`));
