"use strict";

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const { createApp, initializeDatabase } = require("../server");

const ADMIN_TOKEN = "test-admin-token";
let db;
let server;
let baseUrl;

before(async () => {
  db = new DatabaseSync(":memory:");
  initializeDatabase(db);
  server = createApp(db, { adminToken: ADMIN_TOKEN }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

async function sendJson(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || "GET",
    headers: options.body
      ? { "Content-Type": "application/json", ...(options.headers || {}) }
      : (options.headers || {}),
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  return { status: response.status, body: await response.json() };
}

test("public donor search filters available profiles and returns minimal fields", async () => {
  const result = await sendJson("/api/donors?bloodGroup=O%2B&area=Northside");

  assert.equal(result.status, 200);
  assert.deepEqual(result.body.donors, [{
    displayName: "Alex (sample)",
    bloodGroup: "O+",
    area: "Northside"
  }]);

  const unavailable = await sendJson("/api/donors?bloodGroup=O-");
  assert.deepEqual(unavailable.body.donors, []);
});

test("donor registration validates allowed fields and hides unavailable profiles", async () => {
  const hidden = await sendJson("/api/donors", {
    method: "POST",
    body: { displayName: "Demo Volunteer", bloodGroup: "B+", area: "Northside", available: false }
  });
  assert.equal(hidden.status, 201);

  const hiddenSearch = await sendJson("/api/donors?bloodGroup=B%2B&area=Northside");
  assert.equal(hiddenSearch.body.donors.some((donor) => donor.displayName === "Demo Volunteer"), false);

  const invalid = await sendJson("/api/donors", {
    method: "POST",
    body: {
      displayName: "Demo Volunteer",
      bloodGroup: "B+",
      area: "Northside",
      available: true,
      phoneNumber: "555-0100"
    }
  });
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.error, /only displayName/);

  const visible = await sendJson("/api/donors", {
    method: "POST",
    body: { displayName: "Demo Helper", bloodGroup: "B+", area: "Northside", available: true }
  });
  assert.equal(visible.status, 201);
  const visibleSearch = await sendJson("/api/donors?bloodGroup=B%2B&area=Northside");
  assert.equal(visibleSearch.body.donors.some((donor) => donor.displayName === "Demo Helper"), true);
});

test("request submission stores a minimal record and returns same-filter demo matches", async () => {
  const result = await sendJson("/api/requests", {
    method: "POST",
    body: { bloodGroup: "A-", area: "Lakeside", urgency: "urgent" }
  });

  assert.equal(result.status, 201);
  assert.equal(result.body.matches.length, 1);
  assert.equal(result.body.matches[0].displayName, "Jamie (sample)");
  assert.match(result.body.message, /not sent/i);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM blood_requests").get().count, 1);

  const invalid = await sendJson("/api/requests", {
    method: "POST",
    body: { bloodGroup: "A-", area: "Lakeside", urgency: "urgent", patientName: "Not accepted" }
  });
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.error, /patient details/);
});

test("request history is restricted to the configured admin token", async () => {
  const unauthorized = await sendJson("/api/requests");
  assert.equal(unauthorized.status, 401);

  const authorized = await sendJson("/api/requests", {
    headers: { Authorization: `Bearer ${ADMIN_TOKEN}` }
  });
  assert.equal(authorized.status, 200);
  assert.equal(authorized.body.requests.length, 1);
  assert.deepEqual(Object.keys(authorized.body.requests[0]), [
    "id",
    "bloodGroup",
    "area",
    "urgency",
    "createdAt"
  ]);
});
