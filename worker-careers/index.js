// NWS Careers API — receives job applications from https://nwsthai.com/careers/
// and emails them (with the PDF resume attached) to the recruitment mailbox
// through Microsoft Graph, using the company's Microsoft 365 tenant.
//
// POST /api/apply   multipart/form-data
//   jobId, firstName, lastName, birthDate, education, major, email, phone,
//   turnstileToken, resume (PDF)
//
// Secrets (wrangler secret put): TURNSTILE_SECRET, GRAPH_CLIENT_SECRET
// Vars (wrangler.toml): GRAPH_TENANT_ID, GRAPH_CLIENT_ID, MAIL_FROM, MAIL_TO, JOBS_URL

import rules from "../careers/careers-rules.js";

const ALLOWED_ORIGINS = ["https://nwsthai.com", "https://www.nwsthai.com", "http://localhost:4173"];
const GRAPH_TIMEOUT_MS = 15000;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/health") return json({ ok: true }, 200, cors);
    if (url.pathname !== "/api/apply" || request.method !== "POST") {
      return json({ ok: false, messageCode: "NOT_FOUND" }, 404, cors);
    }
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ ok: false, messageCode: "FORBIDDEN_ORIGIN" }, 403, cors);

    const referenceId = makeReferenceId();
    const fail = (status, messageCode) => json({ ok: false, messageCode, referenceId }, status, cors);

    if (!env.TURNSTILE_SECRET || !env.GRAPH_CLIENT_SECRET || !env.GRAPH_TENANT_ID || !env.GRAPH_CLIENT_ID) {
      return fail(503, "EMAIL_DELIVERY_UNAVAILABLE");
    }

    // 1. Size guard before reading the body
    const declared = Number(request.headers.get("Content-Length") || "0");
    if (declared > rules.MAX_REQUEST_BYTES) return fail(413, "PAYLOAD_TOO_LARGE");

    // 2. Rate limit per IP
    const ip = request.headers.get("CF-Connecting-IP") || "";
    if (env.RATE_LIMITER) {
      try {
        const { success } = await env.RATE_LIMITER.limit({ key: ip || "unknown" });
        if (!success) return fail(429, "RATE_LIMITED");
      } catch (e) {
        return fail(503, "RATE_LIMITER_UNAVAILABLE");
      }
    }

    // 3. Parse form
    let form;
    try {
      form = await request.formData();
    } catch (e) {
      return fail(400, "INVALID_PAYLOAD");
    }
    const text = (k) => (typeof form.get(k) === "string" ? form.get(k) : "");

    // 4. Human verification (single-use token)
    const token = text("turnstileToken");
    if (!token) return fail(400, "CAPTCHA_REQUIRED");
    const human = await verifyTurnstile(env.TURNSTILE_SECRET, token, ip, referenceId);
    if (!human) return fail(403, "CAPTCHA_FAILED");

    // 5. Applicant fields
    const fieldCheck = rules.validateApplicantFields({
      jobId: text("jobId"),
      firstName: text("firstName"),
      lastName: text("lastName"),
      birthDate: text("birthDate"),
      education: text("education"),
      major: text("major"),
      email: text("email"),
      phone: text("phone"),
    });
    if (!fieldCheck.ok) return fail(fieldCheck.status, fieldCheck.messageCode);
    const data = fieldCheck.data;

    // 6. Position: general application or a currently open job
    let jobTitle = rules.GENERAL_JOB_TITLE;
    if (data.jobId !== rules.GENERAL_JOB_ID) {
      const job = await findOpenJob(env, data.jobId);
      if (!job) return fail(409, "JOB_UNAVAILABLE");
      jobTitle = job.title;
    }

    // 7. Resume: metadata, then real PDF bytes
    const resume = form.get("resume");
    if (!resume || typeof resume === "string") return fail(400, "RESUME_REQUIRED");
    const meta = rules.validatePdfMetadata({ name: resume.name, type: resume.type, size: resume.size });
    if (!meta.ok) return fail(meta.status, meta.messageCode);
    const bytes = new Uint8Array(await resume.arrayBuffer());
    if (bytes.length > rules.MAX_RESUME_BYTES) return fail(413, "RESUME_TOO_LARGE");
    if (!rules.isPdfMagicBytes(bytes)) return fail(415, "RESUME_INVALID_TYPE");
    const pdf = await rules.validatePdfDocument(bytes);
    if (!pdf.ok) return fail(415, "RESUME_INVALID_TYPE");

    // 8. Send to the recruitment mailbox
    const education = rules.findEducationLevel(data.education);
    // Thai characters are stripped by the sanitizer, so prefix the reference ID to keep names unique.
    const fileName = rules.sanitizePdfFilename(`${referenceId}-${resume.name}`);
    const message = buildMessage(env, { referenceId, data, jobTitle, education, fileName, bytes });
    const sent = await sendMail(env, message);
    if (sent === "uncertain") return fail(504, "EMAIL_DELIVERY_UNCERTAIN");
    if (sent !== "ok") return fail(502, "EMAIL_DELIVERY_UNAVAILABLE");

    return json({ ok: true, referenceId, jobId: data.jobId, jobTitle }, 202, cors);
  },
};

/* ---------------------------------------------------------------------- */

async function verifyTurnstile(secret, token, ip, idempotencyKey) {
  try {
    const body = new FormData();
    body.append("secret", secret);
    body.append("response", token);
    if (ip) body.append("remoteip", ip);
    body.append("idempotency_key", idempotencyKey);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const out = await res.json();
    return Boolean(out && out.success && (!out.action || out.action === "careers-apply"));
  } catch (e) {
    return false;
  }
}

async function findOpenJob(env, jobId) {
  try {
    const res = await fetch(env.JOBS_URL || "https://nwsthai.com/careers/jobs.json", { cf: { cacheTtl: 60 } });
    if (!res.ok) return null;
    return rules.findOpenJobById(await res.json(), jobId, Date.now());
  } catch (e) {
    return null;
  }
}

async function getGraphToken(env) {
  const body = new URLSearchParams({
    client_id: env.GRAPH_CLIENT_ID,
    client_secret: env.GRAPH_CLIENT_SECRET,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials",
  });
  const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(env.GRAPH_TENANT_ID)}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error("token " + res.status);
  const out = await res.json();
  return out.access_token;
}

// Returns "ok", "failed" (not sent), or "uncertain" (timed out after the request went out).
async function sendMail(env, message) {
  let token;
  try {
    token = await getGraphToken(env);
  } catch (e) {
    console.log("graph token error", String(e));
    return "failed";
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GRAPH_TIMEOUT_MS);
  try {
    const from = env.MAIL_FROM || "candidate@nwsthai.com";
    const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(from)}/sendMail`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ message, saveToSentItems: false }),
      signal: controller.signal,
    });
    if (res.status === 202) return "ok";
    console.log("graph sendMail error", res.status, await res.text());
    return "failed";
  } catch (e) {
    console.log("graph sendMail exception", String(e));
    return controller.signal.aborted ? "uncertain" : "failed";
  } finally {
    clearTimeout(timer);
  }
}

function buildMessage(env, { referenceId, data, jobTitle, education, fileName, bytes }) {
  const fullName = `${data.firstName} ${data.lastName}`;
  const submitted = new Intl.DateTimeFormat("th-TH", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(new Date());
  const rows = [
    ["ตำแหน่งที่สมัคร / Position", `${jobTitle.th} / ${jobTitle.en}`],
    ["ชื่อ / First name", data.firstName],
    ["นามสกุล / Last name", data.lastName],
    ["วันเกิด / Date of birth", `${formatThaiDate(data.birthDate)} (${data.birthDate}, อายุ ${ageOf(data.birthDate)} ปี)`],
    ["วุฒิการศึกษาสูงสุด / Highest education", education ? `${education.th} / ${education.en}` : data.education],
    ["สาขาที่จบ / Field of study", data.major],
    ["อีเมล / Email", data.email],
    ["เบอร์มือถือ / Mobile", data.phone],
    ["เรซูเม่ / Resume", `${fileName} (แนบท้าย / attached)`],
    ["ส่งเมื่อ / Submitted", `${submitted} น.`],
    ["หมายเลขอ้างอิง / Reference", referenceId],
  ];
  const html = `<div style="font-family:Segoe UI,Tahoma,sans-serif;font-size:14px;color:#1f2937">
<h2 style="margin:0 0 12px;font-size:18px">ใบสมัครงานใหม่จากเว็บไซต์ nwsthai.com</h2>
<table cellpadding="8" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb">
${rows.map(([k, v]) => `<tr><th align="left" style="background:#f8fafc;border:1px solid #e5e7eb;white-space:nowrap">${esc(k)}</th><td style="border:1px solid #e5e7eb">${esc(v)}</td></tr>`).join("\n")}
</table>
<p style="color:#6b7280;font-size:12px">กด Reply เพื่อตอบกลับผู้สมัครได้โดยตรง · Reply goes straight to the applicant.</p>
</div>`;
  return {
    subject: `[สมัครงาน] ${jobTitle.th} — ${fullName} (${referenceId})`,
    body: { contentType: "HTML", content: html },
    toRecipients: [{ emailAddress: { address: env.MAIL_TO || "candidate@nwsthai.com" } }],
    replyTo: [{ emailAddress: { address: data.email, name: fullName } }],
    attachments: [
      {
        "@odata.type": "#microsoft.graph.fileAttachment",
        name: fileName,
        contentType: "application/pdf",
        contentBytes: toBase64(bytes),
      },
    ],
  };
}

/* ---------------------------------------------------------------------- */

function formatThaiDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

function ageOf(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d)) age -= 1;
  return age;
}

function makeReferenceId() {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date()).replace(/-/g, "");
  const rand = crypto.getRandomValues(new Uint8Array(4));
  return `APP-${day}-${Array.from(rand, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function toBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function corsHeaders(origin) {
  const h = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (ALLOWED_ORIGINS.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...headers, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
