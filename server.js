"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const dotenv = require("dotenv");
const express = require("express");

dotenv.config({ path: path.join(__dirname, ".env") });

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const URGENCIES = ["routine", "soon", "urgent"];
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,39}$/u;
const AREA_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} '-]{0,39}$/u;
const PUBLIC_DONOR_FIELDS = `
  SELECT display_name AS displayName, blood_group AS bloodGroup, area
  FROM donors
  WHERE available = 1
`;

function normalizeText(value) {
  return value.trim().replace(/\s+/g, " ");
}

function hasOnlyKeys(body, expectedKeys) {
  return body && typeof body === "object" && !Array.isArray(body)
    && Object.keys(body).every((key) => expectedKeys.includes(key));
}

function validDisplayName(value) {
  return typeof value === "string"
    && DISPLAY_NAME_PATTERN.test(normalizeText(value));
}

function validArea(value) {
  return typeof value === "string"
    && AREA_PATTERN.test(normalizeText(value));
}

function validateDonor(body) {
  if (!hasOnlyKeys(body, ["displayName", "bloodGroup", "area", "available"])) {
    return "Provide only displayName, bloodGroup, area, and available.";
  }
  if (!validDisplayName(body.displayName)) {
    return "Enter a display name using up to 40 letters, spaces, apostrophes, periods, or hyphens.";
  }
  if (!BLOOD_GROUPS.includes(body.bloodGroup)) {
    return "Choose one of the listed blood groups.";
  }
  if (!validArea(body.area)) {
    return "Enter a general area using up to 40 letters, spaces, apostrophes, or hyphens. Do not enter an address.";
  }
  if (typeof body.available !== "boolean") {
    return "Choose whether this fictional profile is available.";
  }
  return null;
}

function validateRequest(body) {
  if (!hasOnlyKeys(body, ["bloodGroup", "area", "urgency"])) {
    return "Provide only bloodGroup, area, and urgency. Do not include patient details.";
  }
  if (!BLOOD_GROUPS.includes(body.bloodGroup)) {
    return "Choose one of the listed blood groups.";
  }
  if (!validArea(body.area)) {
    return "Enter a general area using up to 40 letters, spaces, apostrophes, or hyphens. Do not enter an address.";
  }
  if (!URGENCIES.includes(body.urgency)) {
    return "Choose routine, soon, or urgent for demo urgency.";
  }
  return null;
}

function validateDonorFilters(query) {
  const allowedKeys = ["bloodGroup", "area"];
  if (Object.keys(query).some((key) => !allowedKeys.includes(key))) {
    return "Use only bloodGroup and area search filters.";
  }
  if (query.bloodGroup && !BLOOD_GROUPS.includes(query.bloodGroup)) {
    return "Choose one of the listed blood groups.";
  }
  if (query.area && !validArea(query.area)) {
    return "Enter a general area only; do not enter an address.";
  }
  return null;
}

function initializeDatabase(db) {
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(fs.readFileSync(path.join(__dirname, "database", "schema.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(__dirname, "database", "seed.sql"), "utf8"));
}

function isAuthorizedAdmin(req, token) {
  if (!token) return false;
  const authorization = req.get("authorization") || "";
  const match = /^Bearer ([^\s]+)$/.exec(authorization);
  if (!match) return false;
  const supplied = Buffer.from(match[1]);
  const expected = Buffer.from(token);
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

function createApp(db, options = {}) {
  const app = express();
  const adminToken = options.adminToken || "";

  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'"
    });
    if (req.path.startsWith("/api/")) res.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "4kb", strict: true }));

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/donors", (req, res) => {
    const validationError = validateDonorFilters(req.query);
    if (validationError) return res.status(400).json({ error: validationError });

    const donors = db.prepare(`
      ${PUBLIC_DONOR_FIELDS}
      AND (? = '' OR blood_group = ?)
      AND (? = '' OR area = ? COLLATE NOCASE)
      ORDER BY display_name COLLATE NOCASE, area COLLATE NOCASE
    `).all(
      req.query.bloodGroup || "",
      req.query.bloodGroup || "",
      req.query.area ? normalizeText(req.query.area) : "",
      req.query.area ? normalizeText(req.query.area) : ""
    );
    return res.json({ donors });
  });

  app.post("/api/donors", (req, res) => {
    const validationError = validateDonor(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    db.prepare(`
      INSERT INTO donors (display_name, blood_group, area, available, is_sample)
      VALUES (?, ?, ?, ?, 0)
    `).run(
      normalizeText(req.body.displayName),
      req.body.bloodGroup,
      normalizeText(req.body.area),
      req.body.available ? 1 : 0
    );
    return res.status(201).json({
      message: "Fictional demo profile saved to the local SQLite database."
    });
  });

  app.post("/api/requests", (req, res) => {
    const validationError = validateRequest(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    const area = normalizeText(req.body.area);
    let matches;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`
        INSERT INTO blood_requests (blood_group, area, urgency)
        VALUES (?, ?, ?)
      `).run(req.body.bloodGroup, area, req.body.urgency);

      matches = db.prepare(`
        ${PUBLIC_DONOR_FIELDS}
        AND blood_group = ?
        AND area = ? COLLATE NOCASE
        ORDER BY display_name COLLATE NOCASE
      `).all(req.body.bloodGroup, area);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return res.status(201).json({
      message: "Demo request saved. It was not sent to a hospital, blood bank, or donor.",
      matches
    });
  });

  app.get("/api/requests", (req, res) => {
    if (!adminToken) {
      return res.status(503).json({ error: "Request history is disabled until an admin token is configured on the server." });
    }
    if (!isAuthorizedAdmin(req, adminToken)) {
      return res.status(401).json({ error: "Admin authorization is required to retrieve request history." });
    }
    const requests = db.prepare(`
      SELECT id, blood_group AS bloodGroup, area, urgency, created_at AS createdAt
      FROM blood_requests
      ORDER BY id DESC
      LIMIT 100
    `).all();
    return res.json({ requests });
  });

  app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
  });
  app.get("/index.html", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
  });
  app.get("/style.css", (req, res) => {
    res.sendFile(path.join(__dirname, "style.css"));
  });
  app.get("/app.js", (req, res) => {
    res.sendFile(path.join(__dirname, "app.js"));
  });

  app.use("/api", (req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app.use((req, res) => {
    res.status(404).type("text").send("Page not found.");
  });
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must contain valid JSON." });
    }
    if (error.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body is too large." });
    }
    console.error("Request failed:", error.message);
    return res.status(500).json({ error: "The server could not complete that request." });
  });

  return app;
}

function startServer() {
  const port = Number(process.env.PORT || 3000);
  const databasePath = path.resolve(process.env.DATABASE_PATH || path.join(__dirname, "database", "smart-blood-donor.sqlite"));
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });

  const db = new DatabaseSync(databasePath);
  initializeDatabase(db);
  const app = createApp(db);
  const server = app.listen(port, "127.0.0.1", () => {
    console.log(`Smart Blood Donor is running at http://127.0.0.1:${port}`);
    console.log(`SQLite database: ${databasePath}`);
  });

  function shutdown() {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  }
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  return { app, db, server };
}

if (require.main === module) startServer();

module.exports = { createApp, initializeDatabase, startServer };
