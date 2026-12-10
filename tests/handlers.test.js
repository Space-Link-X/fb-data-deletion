import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";

process.env.FB_APP_SECRET = "test-secret";

const { createDataDeletionHandler } = await import("../api/data-deletion.js");
const { createDeletionStatusHandler } = await import("../api/deletion-status.js");

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    ended: false,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    },
  };
}

function buildSignedRequest({ userId = "u1", algorithm = "HMAC-SHA256", secret = process.env.FB_APP_SECRET } = {}) {
  const payload = Buffer.from(JSON.stringify({ user_id: userId, algorithm })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payload).digest().toString("base64url");
  return `${sig}.${payload}`;
}

test("data-deletion returns 405 for non-POST", async () => {
  const handler = createDataDeletionHandler({ set: async () => {} });
  const res = createMockRes();

  await handler({ method: "GET", body: {} }, res);
  assert.equal(res.statusCode, 405);
});

test("data-deletion saves processing record for valid signature", async () => {
  const calls = [];
  const handler = createDataDeletionHandler({
    set: async (...args) => calls.push(args),
  });
  const res = createMockRes();

  await handler({ method: "POST", body: { signed_request: buildSignedRequest() } }, res);

  assert.equal(res.statusCode, 200);
  assert.ok(res.body.confirmation_code);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].status, "processing");
});

test("data-deletion rejects invalid signature with 400", async () => {
  const handler = createDataDeletionHandler({ set: async () => { throw new Error("should not call"); } });
  const res = createMockRes();

  const invalid = `short.${Buffer.from(JSON.stringify({ user_id: "u1", algorithm: "HMAC-SHA256" })).toString("base64url")}`;
  await handler({ method: "POST", body: { signed_request: invalid } }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.confirmation_code, undefined);
});

test("data-deletion handles invalid algorithm", async () => {
  const handler = createDataDeletionHandler({ set: async () => { throw new Error("should not call"); } });
  const res = createMockRes();

  await handler({ method: "POST", body: { signed_request: buildSignedRequest({ algorithm: "HMAC-SHA1" }) } }, res);

  assert.equal(res.statusCode, 400);
});

test("data-deletion rejects missing signed_request and garbage", async () => {
  const handler = createDataDeletionHandler({ set: async () => { throw new Error("should not call"); } });
  for (const body of [{}, { signed_request: "invalid" }]) {
    const res = createMockRes();
    await handler({ method: "POST", body }, res);
    assert.equal(res.statusCode, 400);
  }
});

test("data-deletion accepts requests signed by an extra app secret (FB_APP_SECRETS)", async () => {
  process.env.FB_APP_SECRETS = "other-app-secret, publisher-secret";
  const calls = [];
  const handler = createDataDeletionHandler({ set: async (...a) => calls.push(a) });
  const res = createMockRes();
  await handler({ method: "POST", body: { signed_request: buildSignedRequest({ secret: "publisher-secret" }) } }, res);
  delete process.env.FB_APP_SECRETS;
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.confirmation_code);
  assert.equal(calls.length, 1);
});

test("data-deletion still returns 200 for a valid request when storage fails", async () => {
  const handler = createDataDeletionHandler({ set: async () => { throw new Error("redis down"); } });
  const res = createMockRes();
  await handler({ method: "POST", body: { signed_request: buildSignedRequest() } }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.confirmation_code);
});

test("deletion-status handles OPTIONS preflight", async () => {
  const handler = createDeletionStatusHandler({ get: async () => null, set: async () => {} });
  const res = createMockRes();

  await handler({ method: "OPTIONS", query: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Access-Control-Allow-Methods"], "GET, OPTIONS");
  assert.equal(res.ended, true);
});

test("deletion-status transitions processing to completed", async () => {
  const now = 1000;
  const realNow = Date.now;
  Date.now = () => now;

  const setCalls = [];
  const handler = createDeletionStatusHandler({
    get: async () => ({ status: "processing", completeAt: 900 }),
    set: async (...args) => setCalls.push(args),
  });
  const res = createMockRes();

  await handler({ method: "GET", query: { code: "abc" } }, res);

  Date.now = realNow;

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, "completed");
  assert.equal(setCalls.length, 1);
});

test("deletion-status validates method and missing code", async () => {
  const handler = createDeletionStatusHandler({ get: async () => null, set: async () => {} });

  const methodRes = createMockRes();
  await handler({ method: "POST", query: {} }, methodRes);
  assert.equal(methodRes.statusCode, 405);

  const codeRes = createMockRes();
  await handler({ method: "GET", query: {} }, codeRes);
  assert.equal(codeRes.statusCode, 400);
});
