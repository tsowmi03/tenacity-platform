import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Run the real TypeScript modules with SendGrid and the environment replaced.
const loadModule = (relativePath, mocks, globals) => {
  const filename = path.join(root, relativePath);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const module = { exports: {} };
  const require = (id) => {
    if (Object.hasOwn(mocks, id)) return mocks[id];
    if (id.startsWith("@lib/")) return loadModule(`src/lib/${id.slice(5)}.ts`, mocks, globals);
    throw new Error(`Unexpected dependency: ${id}`);
  };
  vm.runInNewContext(source, { module, exports: module.exports, require, ...globals }, { filename });
  return module.exports;
};

// `sendFails` makes SendGrid reject; `saveFails` makes Firestore reject.
const setup = (env, { sendFails = false, saveFails = false } = {}) => {
  const sent = [];
  const errors = [];
  const leads = [];
  const captured = [];
  const sendgrid = {
    default: {
      setApiKey: () => {},
      send: async (message) => {
        if (sendFails) throw new Error("SendGrid rejected the message");
        sent.push(message);
      },
    },
  };
  const firebaseAdmin = {
    getAdminDb: () => ({
      collection: (name) => ({
        doc: () => {
          const lead = { collection: name, data: null };
          return {
            set: async (data) => {
              if (saveFails) throw new Error("Firestore is unavailable");
              lead.data = { ...data };
              leads.push(lead);
            },
            update: async (changes) => Object.assign(lead.data, changes),
          };
        },
      }),
    }),
  };
  const analyticsServer = {
    captureServerEvent: async (event, properties) => captured.push({ event, properties }),
  };
  const warnings = [];
  const verified = [];
  const turnstile = {
    requestIp: () => "203.0.113.1",
    verifyTurnstile: async (token) => { verified.push(token); return token === "good-token"; },
  };
  const globals = {
    process: { env },
    console: { error: (...args) => errors.push(args.join(" ")), warn: (...args) => warnings.push(args.join(" ")) },
  };
  const mocks = {
    "@sendgrid/mail": sendgrid,
    "@lib/turnstile": turnstile,
    "@lib/firebaseAdmin": firebaseAdmin,
    "@lib/analyticsServer": analyticsServer,
    "firebase-admin/firestore": { FieldValue: { serverTimestamp: () => "SERVER_TIMESTAMP" } },
  };
  return { sent, errors, warnings, verified, leads, captured, mocks, globals };
};

// Objects made inside the sandbox have its prototypes, so compare copies.
const plain = (value) => JSON.parse(JSON.stringify(value));

const response = () => {
  const res = { statusCode: 0, body: null, headers: {} };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  res.setHeader = (name, value) => { res.headers[name] = value; };
  return res;
};

const enquiry = { method: "POST", body: { name: "Test Parent", email: "parent@example.com", phoneNumber: "0400000000", turnstileToken: "good-token" } };
const fullEnv = { SENDGRID_API_KEY: "SG.key", SENDER_EMAIL: "no-reply@example.com", RECIEVER_EMAIL: "enquiries@example.com" };

test("sendGridConfig names exactly the unset or blank variables", () => {
  const { mocks, globals } = setup({});
  const { sendGridConfig } = loadModule("src/lib/adminNotification.ts", mocks, globals);
  assert.deepEqual([...sendGridConfig(fullEnv).missing], []);
  assert.deepEqual([...sendGridConfig({ SENDGRID_API_KEY: "SG.key", SENDER_EMAIL: " " }).missing], ["SENDER_EMAIL", "RECIEVER_EMAIL"]);
});

test("the enquiry route logs which variable is missing, never its value", async () => {
  const { sent, errors, leads, captured, mocks, globals } = setup({ SENDER_EMAIL: "no-reply@example.com" });
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler(enquiry, res);
  assert.equal(sent.length, 0);
  assert.equal(errors[0], "Missing SendGrid configuration for enquiry email: SENDGRID_API_KEY, RECIEVER_EMAIL");
  // WEB-13 lost a month of enquiries this way. Now the enquiry is kept, the
  // family is not shown an error, and the failure is reported (AWP-29).
  assert.equal(res.statusCode, 200);
  assert.equal(leads[0].data.emailStatus, "failed");
  assert.deepEqual(plain(captured), [
    { event: "lead_delivery_failed", properties: { source: "enquiry", lead_saved: true, email_sent: false } },
  ]);
});

test("the enquiry route sends when all three are set", async () => {
  const { sent, errors, mocks, globals } = setup(fullEnv);
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler(enquiry, res);
  assert.equal(res.statusCode, 200);
  assert.equal(sent[0].to, "enquiries@example.com");
  assert.deepEqual(errors, []);
});

test("an enquiry is saved as a new lead before the email is sent", async () => {
  const { sent, leads, captured, mocks, globals } = setup(fullEnv);
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler({ method: "POST", body: { ...enquiry.body, reason: "Enquiry Request for Year 7 Maths", additionalInfo: " Do you have Thursdays? " } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(sent.length, 1);
  assert.equal(leads.length, 1);
  assert.equal(leads[0].collection, "leads");
  assert.deepEqual(plain(leads[0].data), {
    source: "enquiry",
    name: "Test Parent",
    email: "parent@example.com",
    phone: "0400000000",
    reason: "Enquiry Request for Year 7 Maths",
    message: "Do you have Thursdays?",
    status: "new",
    note: "",
    emailStatus: "sent",
    createdAt: "SERVER_TIMESTAMP",
  });
  assert.deepEqual(plain(captured), []);
});

test("an enquiry whose email fails is still saved, marked failed and reported", async () => {
  const { leads, captured, mocks, globals } = setup(fullEnv, { sendFails: true });
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler(enquiry, res);
  assert.equal(res.statusCode, 200);
  assert.equal(leads[0].data.emailStatus, "failed");
  assert.equal(captured[0].event, "lead_delivery_failed");
  assert.deepEqual(plain(captured[0].properties), { source: "enquiry", lead_saved: true, email_sent: false });
});

test("an enquiry that cannot be saved is still emailed, and the gap is reported", async () => {
  const { sent, leads, captured, mocks, globals } = setup(fullEnv, { saveFails: true });
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler(enquiry, res);
  assert.equal(res.statusCode, 200);
  assert.equal(sent.length, 1);
  assert.equal(leads.length, 0);
  assert.deepEqual(plain(captured[0].properties), { source: "enquiry", lead_saved: false, email_sent: true });
});

test("the family is told it failed only when the enquiry reached nobody", async () => {
  const { mocks, globals } = setup(fullEnv, { sendFails: true, saveFails: true });
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler(enquiry, res);
  assert.equal(res.statusCode, 502);
});

const timeRequest = {
  method: "POST",
  body: {
    name: "Test Parent",
    email: "parent@example.com",
    phone: "0400000000",
    studentYear: "Year 7",
    subjects: ["English", "Maths", "Chemistry"],
    preferredDays: ["Thursday", "Monday", "Sunday"],
    preferredTimes: "After 5pm",
    turnstileToken: "good-token",
  },
};

test("a class time request is saved as a lead and emailed", async () => {
  const { sent, leads, mocks, globals } = setup(fullEnv);
  const handler = loadModule("src/pages/api/class-time-request.ts", mocks, globals).default;
  const res = response();
  await handler(timeRequest, res);
  assert.equal(res.statusCode, 200);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].html.includes("Days that suit: Monday, Thursday"));
  // Only the listed years, subjects and days are kept.
  assert.deepEqual(plain(leads[0].data), {
    source: "no_suitable_time",
    name: "Test Parent",
    email: "parent@example.com",
    phone: "0400000000",
    reason: "No class time suits (Year 7 Maths & English)",
    message: "After 5pm",
    studentYear: "Year 7",
    subjects: ["Maths", "English"],
    preferredDays: ["Monday", "Thursday"],
    status: "new",
    note: "",
    emailStatus: "sent",
    createdAt: "SERVER_TIMESTAMP",
  });
});

test("a class time request needs a day and a contact", async () => {
  const { leads, mocks, globals } = setup(fullEnv);
  const handler = loadModule("src/pages/api/class-time-request.ts", mocks, globals).default;
  for (const body of [
    { ...timeRequest.body, preferredDays: [] },
    { ...timeRequest.body, phone: " " },
    { ...timeRequest.body, email: "not-an-email" },
  ]) {
    const res = response();
    await handler({ method: "POST", body }, res);
    assert.equal(res.statusCode, 400);
  }
  assert.equal(leads.length, 0);
});

test("spam never becomes a lead", async () => {
  for (const route of ["src/pages/api/send-email.ts", "src/pages/api/class-time-request.ts"]) {
    const { sent, leads, mocks, globals } = setup(fullEnv);
    const handler = loadModule(route, mocks, globals).default;
    const base = route.includes("class-time") ? timeRequest.body : enquiry.body;
    for (const body of [
      { ...base, website: "http://spam.example" },
      { ...base, turnstileToken: "" },
      { ...base, turnstileToken: "bad-token" },
    ]) {
      await handler({ method: "POST", body }, response());
    }
    assert.equal(leads.length, 0);
    assert.equal(sent.length, 0);
  }
});

test("admin notifications name the missing variable too", async () => {
  const { errors, mocks, globals } = setup({ SENDGRID_API_KEY: "SG.key", RECIEVER_EMAIL: "enquiries@example.com" });
  const { sendAdminNotification } = loadModule("src/lib/adminNotification.ts", mocks, globals);
  assert.equal(await sendAdminNotification({ subject: "s", heading: "h", intro: "i", details: [] }), false);
  assert.deepEqual(errors, ["Missing SendGrid configuration for admin notification: SENDER_EMAIL"]);
});

test("the enquiry route rejects a request with no verification token", async () => {
  const { sent, warnings, verified, mocks, globals } = setup(fullEnv);
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler({ method: "POST", body: { ...enquiry.body, turnstileToken: "" } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(sent.length, 0);
  assert.equal(verified.length, 0);
  assert.deepEqual(warnings, ["Enquiry blocked: no verification token."]);
});

test("the enquiry route rejects a token Turnstile does not accept", async () => {
  const { sent, warnings, mocks, globals } = setup(fullEnv);
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler({ method: "POST", body: { ...enquiry.body, turnstileToken: "bad-token" } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(sent.length, 0);
  assert.deepEqual(warnings, ["Enquiry blocked: verification failed."]);
});

test("a filled honeypot looks like success but sends nothing and logs no details", async () => {
  const { sent, warnings, verified, mocks, globals } = setup(fullEnv);
  const handler = loadModule("src/pages/api/send-email.ts", mocks, globals).default;
  const res = response();
  await handler({ method: "POST", body: { ...enquiry.body, website: "http://spam.example" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(sent.length, 0);
  assert.equal(verified.length, 0);
  assert.deepEqual(warnings, ["Enquiry blocked: honeypot field filled."]);
  assert.ok(!warnings.join(" ").includes("parent@example.com"));
});
