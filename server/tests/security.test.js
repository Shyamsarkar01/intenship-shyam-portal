const test = require("node:test");
const assert = require("node:assert/strict");
const supertest = require("supertest");
const { app } = require("../server");

process.env.JWT_SECRET = "test-secret-with-at-least-32-characters";

test("health endpoint is reachable", async () => {
  const response = await supertest(app).get("/api/health");
  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
});

test("protected route requires bearer authentication", async () => {
  const response = await supertest(app).get("/api/auth/me");
  assert.equal(response.status, 401);
  assert.equal(response.body.message, "Authentication required");
});

test("login validates required fields", async () => {
  const response = await supertest(app).post("/api/auth/login").send({});
  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
});

test("unknown route returns JSON 404", async () => {
  const response = await supertest(app).get("/api/unknown-security-test-route");
  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
});

test("payment webhook rejects invalid signature", async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";
  const response = await supertest(app)
    .post("/api/payments/webhook")
    .set("x-razorpay-signature", "invalid")
    .set("Content-Type", "application/json")
    .send(JSON.stringify({ event: "payment.failed" }));
  assert.equal(response.status, 400);
});
