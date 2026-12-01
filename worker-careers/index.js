// NWS Careers API — receives job applications from https://nwsthai.com/careers/
// and emails them (with the PDF resume attached) to the recruitment mailbox
// through Microsoft Graph, using the company's Microsoft 365 tenant.
//
// POST /api/apply   multipart/form-data
//   jobId, firstName, lastName, birthDate, education, major, email, phone,
//   resume (PDF, DOCX or DOC, max 10 MB)
// Header X-Turnstile-Token carries the Turnstile token so it is verified before the body is read.
//
// Resumes up to 3 MB are attached inline (sendMail). Larger files go through a
// draft + attachment upload session, which needs the "Application Mail.ReadWrite"
// role scoped to the candidate mailbox in addition to "Application Mail.Send".
//
// Secrets (wrangler secret put): TURNSTILE_SECRET, GRAPH_CLIENT_SECRET
// Vars (wrangler.toml): GRAPH_TENANT_ID, GRAPH_CLIENT_ID, MAIL_FROM, MAIL_TO, JOBS_URL
// Local testing only: ALLOW_LOCALHOST = "true" also allows http://localhost:4173 (never set in production).

import rules from "../careers/careers-rules.js";

const PRODUCTION_ORIGINS = ["https://nwsthai.com", "https://www.nwsthai.com"];
const LOCAL_ORIGIN = "http://localhost:4173";
const GRAPH_TIMEOUT_MS = 15000;
const INLINE_ATTACHMENT_MAX = 3 * 1024 * 1024; // Graph limit for attachments sent in one request
const UPLOAD_CHUNK_BYTES = 10 * 320 * 1024; // 3.125 MiB, under the 4 MB per-request limit

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const allowed = allowedOrigins(env);
    const cors = corsHeaders(origin, allowed);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/health") return json({ ok: true }, 200, cors);
    if (url.pathname !== "/api/apply" || request.method !== "POST") {
      return json({ ok: false, messageCode: "NOT_FOUND" }, 404, cors);
    }
    const referenceId = makeReferenceId();
    const ip = request.headers.get("CF-Connecting-IP") || "";
    const country = (request.cf && request.cf.country) || "";
    const logEvent = (event, fields) => {
      const p = securityLog(event, fields);
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
    };
    const fail = (status, messageCode) => {
      // Security-relevant rejections are logged without personal data (IP is hashed).
      if (status === 403 || status === 429 || status === 413 || status === 411 || status === 415) {
        logEvent("application_rejected", { referenceId, status, messageCode, ip, country });
      }
      return json({ ok: false, messageCode, referenceId }, status, cors);
    };

    if (!allowed.includes(origin)) return fail(403, "FORBIDDEN_ORIGIN");

    if (!env.TURNSTILE_SECRET || !env.GRAPH_CLIENT_SECRET || !env.GRAPH_TENANT_ID || !env.GRAPH_CLIENT_ID) {
      return fail(503, "EMAIL_DELIVERY_UNAVAILABLE");
    }

    // 1. Size guard before reading the body. Browsers always send Content-Length for
    //    FormData uploads, so a missing or oversized one is refused.
    const declaredHeader = request.headers.get("Content-Length");
    const declared = Number(declaredHeader);
    if (!declaredHeader || !Number.isFinite(declared) || declared <= 0) return fail(411, "INVALID_PAYLOAD");
    if (declared > rules.MAX_REQUEST_BYTES) return fail(413, "PAYLOAD_TOO_LARGE");

    // 2. Rate limit per IP
    if (env.RATE_LIMITER) {
      try {
        const { success } = await env.RATE_LIMITER.limit({ key: ip || "unknown" });
        if (!success) return fail(429, "RATE_LIMITED");
      } catch (e) {
        return fail(503, "RATE_LIMITER_UNAVAILABLE");
      }
    }

    // 3. Human verification (single-use token), before the body is read
    const token = request.headers.get("X-Turnstile-Token") || "";
    if (!token || token.length > 2048) return fail(400, "CAPTCHA_REQUIRED");
    const verificationError = await verifyTurnstile(env.TURNSTILE_SECRET, token, ip);
    if (verificationError) {
      logEvent("turnstile_rejected", { referenceId, reason: verificationError });
      return fail(403, "CAPTCHA_FAILED");
    }

    // 4. Parse form
    let form;
    try {
      form = await request.formData();
    } catch (e) {
      return fail(400, "INVALID_PAYLOAD");
    }
    const text = (k) => (typeof form.get(k) === "string" ? form.get(k) : "");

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

    // 7. Resume: metadata, then the real file content
    const resume = form.get("resume");
    if (!resume || typeof resume === "string") return fail(400, "RESUME_REQUIRED");
    const meta = rules.validateResumeMetadata({ name: resume.name, type: resume.type, size: resume.size });
    if (!meta.ok) return fail(meta.status, meta.messageCode);
    let bytes;
    let content;
    try {
      bytes = new Uint8Array(await resume.arrayBuffer());
      content = await rules.validateResumeDocument(bytes, meta.kind);
    } catch (e) {
      return fail(415, "RESUME_INVALID_TYPE");
    }
    if (!content.ok) {
      return fail(content.messageCode === "RESUME_TOO_LARGE" ? 413 : 415, content.messageCode);
    }

    // 8. Send to the recruitment mailbox
    const education = rules.findEducationLevel(data.education);
    // Thai characters are stripped by the sanitizer, so prefix the reference ID to keep names unique.
    const fileName = rules.sanitizeResumeFilename(`${referenceId}-${resume.name}`, meta.kind);
    const contentType = rules.RESUME_TYPES[meta.kind].contentType;
    const message = buildMessage(env, { referenceId, data, jobTitle, education, fileName });
    const sent = await sendMail(env, message, { name: fileName, contentType, bytes });
    if (sent === "uncertain") return fail(504, "EMAIL_DELIVERY_UNCERTAIN");
    if (sent !== "ok") return fail(502, "EMAIL_DELIVERY_UNAVAILABLE");

    logEvent("application_sent", { referenceId, jobId: data.jobId, kind: meta.kind, size: bytes.length, country });
    return json({ ok: true, referenceId, jobId: data.jobId, jobTitle }, 202, cors);
  },
};

/* ---------------------------------------------------------------------- */

async function verifyTurnstile(secret, token, ip) {
  try {
    const body = new URLSearchParams();
    body.append("secret", secret);
    body.append("response", token);
    if (ip) body.append("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const out = await res.json();
    if (!res.ok) return `siteverify-http-${res.status}`;
    if (out?.success === true) {
      return !out.action || out.action === "careers-apply" ? null : "action-mismatch";
    }
    const codes = out?.["error-codes"];
    return Array.isArray(codes)
      ? codes.filter((code) => typeof code === "string" && /^[a-z-]{1,64}$/.test(code)).slice(0, 5).join(",") || "unknown"
      : "unknown";
  } catch (e) {
    return "siteverify-request-failed";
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

// Returns "ok", "failed" (not sent), or "uncertain" (timed out after the send request went out).
async function sendMail(env, message, file) {
  let token;
  try {
    token = await getGraphToken(env);
  } catch (e) {
    console.log("graph token error", String(e));
    return "failed";
  }
  const mailbox = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(env.MAIL_FROM || "candidate@nwsthai.com")}`;
  const auth = { authorization: `Bearer ${token}` };

  if (file.bytes.length <= INLINE_ATTACHMENT_MAX) {
    const inline = {
      ...message,
      attachments: [
        {
          "@odata.type": "#microsoft.graph.fileAttachment",
          name: file.name,
          contentType: file.contentType,
          contentBytes: toBase64(file.bytes),
        },
      ],
    };
    return graphSend(`${mailbox}/sendMail`, auth, { message: inline, saveToSentItems: false });
  }

  // Large file: draft -> upload session -> send
  let draftId = "";
  try {
    const draftRes = await timedFetch(`${mailbox}/messages`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify(message),
    });
    if (!draftRes.ok) {
      console.log("graph draft error", draftRes.status, await draftRes.text());
      return "failed";
    }
    draftId = (await draftRes.json()).id;

    const sessionRes = await timedFetch(`${mailbox}/messages/${encodeURIComponent(draftId)}/attachments/createUploadSession`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({
        AttachmentItem: { attachmentType: "file", name: file.name, size: file.bytes.length, contentType: file.contentType },
      }),
    });
    if (!sessionRes.ok) throw new Error("upload session " + sessionRes.status + " " + (await sessionRes.text()));
    const { uploadUrl } = await sessionRes.json();

    for (let start = 0; start < file.bytes.length; start += UPLOAD_CHUNK_BYTES) {
      const chunk = file.bytes.subarray(start, Math.min(start + UPLOAD_CHUNK_BYTES, file.bytes.length));
      const end = start + chunk.length - 1;
      const putRes = await timedFetch(uploadUrl, {
        method: "PUT",
        headers: {
          "content-type": "application/octet-stream",
          "content-range": `bytes ${start}-${end}/${file.bytes.length}`,
        },
        body: chunk,
      });
      if (!putRes.ok) throw new Error("upload chunk " + putRes.status + " " + (await putRes.text()));
    }
  } catch (e) {
    console.log("graph large attachment error", String(e));
    if (draftId) await deleteDraft(mailbox, auth, draftId);
    return "failed";
  }

  const sent = await graphSend(`${mailbox}/messages/${encodeURIComponent(draftId)}/send`, auth, null);
  if (sent === "failed") await deleteDraft(mailbox, auth, draftId);
  return sent;
}

async function graphSend(url, auth, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GRAPH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: body ? { ...auth, "content-type": "application/json" } : { ...auth, "content-length": "0" },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (res.status === 202) return "ok";
    console.log("graph send error", res.status, await res.text());
    return "failed";
  } catch (e) {
    console.log("graph send exception", String(e));
    return controller.signal.aborted ? "uncertain" : "failed";
  } finally {
    clearTimeout(timer);
  }
}

async function timedFetch(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GRAPH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function deleteDraft(mailbox, auth, id) {
  try {
    await timedFetch(`${mailbox}/messages/${encodeURIComponent(id)}`, { method: "DELETE", headers: auth });
  } catch (e) {
    console.log("graph draft cleanup failed", String(e));
  }
}

function buildMessage(env, { referenceId, data, jobTitle, education, fileName }) {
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

function allowedOrigins(env) {
  return env.ALLOW_LOCALHOST === "true" ? PRODUCTION_ORIGINS.concat(LOCAL_ORIGIN) : PRODUCTION_ORIGINS;
}

function corsHeaders(origin, allowed) {
  const h = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, x-turnstile-token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (allowed.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

// One JSON line per security event (visible in Workers Logs). No names, emails or raw IPs.
async function securityLog(event, fields) {
  const out = { event, at: new Date().toISOString() };
  for (const [k, v] of Object.entries(fields)) {
    if (k === "ip") out.ipHash = v ? await hashIp(v) : "";
    else out[k] = v;
  }
  console.log(JSON.stringify(out));
}

async function hashIp(ip) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("nws-careers:" + ip));
  return Array.from(new Uint8Array(digest).subarray(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...headers, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
