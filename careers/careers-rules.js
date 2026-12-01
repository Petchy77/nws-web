/* Shared Careers rules used by both the browser page and the Careers Worker API */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NWSCareersRules = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10 MB
  var MAX_REQUEST_BYTES = MAX_RESUME_BYTES + 256 * 1024; // resume + form fields + multipart overhead

  // Accepted resume formats: extension -> allowed browser MIME types ("" and octet-stream are also allowed)
  var RESUME_TYPES = {
    pdf: { mime: ["application/pdf"], contentType: "application/pdf" },
    docx: {
      mime: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    },
    doc: { mime: ["application/msword"], contentType: "application/msword" }
  };
  var RESUME_ACCEPT = ".pdf,.docx,.doc,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  var MAX_JOB_ID_LENGTH = 80;
  var MAX_NAME_LENGTH = 120;
  var MAX_EMAIL_LENGTH = 254;
  var MAX_PHONE_LENGTH = 30;
  var MAX_MAJOR_LENGTH = 120;
  var MAX_FILENAME_LENGTH = 120;

  var EMAIL_REGEX = /^[^\s@<>()[\]\\.,;:\s@"]+(\.[^\s@<>()[\]\\.,;:\s@"]+)*@[^\s@<>()[\]\\.,;:\s@"]+(\.[^\s@<>()[\]\\.,;:\s@"]+)+$/;
  var PHONE_ALLOWED_REGEX = /^[0-9+\-().\s]+$/;

  function isJobOpen(job, nowMs) {
    if (!job || typeof job !== "object") return false;
    if (job.status !== "open") return false;
    if (job.closesAt === null || job.closesAt === undefined || job.closesAt === "") {
      return true;
    }
    if (typeof job.closesAt !== "string") return false;
    var closesMs = Date.parse(job.closesAt);
    if (!Number.isFinite(closesMs)) return false;
    var refMs = typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now();
    return refMs < closesMs;
  }

  function getOpenJobs(jobsData, nowMs, options) {
    var allowSampleData = Boolean(options && options.allowSampleData);
    if (!jobsData || (jobsData.isSampleData === true && !allowSampleData)) {
      return [];
    }
    var list = Array.isArray(jobsData.jobs) ? jobsData.jobs : [];
    return list.filter(function (job) {
      return isJobOpen(job, nowMs);
    });
  }

  function findOpenJobById(jobsData, jobId, nowMs, options) {
    if (typeof jobId !== "string") return null;
    var normalized = jobId.trim();
    if (!normalized || normalized.length > MAX_JOB_ID_LENGTH) return null;
    var openJobs = getOpenJobs(jobsData, nowMs, options);
    for (var i = 0; i < openJobs.length; i += 1) {
      if (openJobs[i].id === normalized) return openJobs[i];
    }
    return null;
  }

  function hasControlChars(str) {
    return /[\u0000-\u001f\u007f]/.test(str);
  }

  // Applications without a specific opening ("submit your resume")
  var GENERAL_JOB_ID = "general";
  var GENERAL_JOB_TITLE = { th: "ฝากประวัติ (ไม่ระบุตำแหน่ง)", en: "General application" };

  // Highest education level options (value -> labels)
  var EDUCATION_LEVELS = [
    { value: "below-secondary", th: "ต่ำกว่ามัธยมศึกษาตอนปลาย", en: "Below upper secondary" },
    { value: "secondary", th: "มัธยมศึกษาตอนปลาย / ปวช.", en: "Upper secondary / Vocational certificate" },
    { value: "diploma", th: "อนุปริญญา / ปวส.", en: "Diploma / High vocational certificate" },
    { value: "bachelor", th: "ปริญญาตรี", en: "Bachelor's degree" },
    { value: "master", th: "ปริญญาโท", en: "Master's degree" },
    { value: "doctorate", th: "ปริญญาเอก", en: "Doctorate" }
  ];

  var MIN_APPLICANT_AGE = 18;
  var MAX_APPLICANT_AGE = 80;

  function findEducationLevel(value) {
    for (var i = 0; i < EDUCATION_LEVELS.length; i += 1) {
      if (EDUCATION_LEVELS[i].value === value) return EDUCATION_LEVELS[i];
    }
    return null;
  }

  function cleanText(value) {
    return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  }

  // Age in whole years on the given date (Asia/Bangkok calendar is close enough at day precision).
  function ageOn(y, mo, d, now) {
    var age = now.getUTCFullYear() - y;
    if (now.getUTCMonth() + 1 < mo || (now.getUTCMonth() + 1 === mo && now.getUTCDate() < d)) age -= 1;
    return age;
  }

  // Returns null when birthDate (YYYY-MM-DD) is valid, otherwise a message code.
  function checkBirthDate(value, nowMs) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!m) return "BIRTH_DATE_INVALID";
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var date = new Date(Date.UTC(y, mo - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return "BIRTH_DATE_INVALID";
    var now = new Date(typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now() + 7 * 3600 * 1000);
    var age = ageOn(y, mo, d, now);
    if (age < 0) return "BIRTH_DATE_INVALID";
    if (age < MIN_APPLICANT_AGE) return "BIRTH_DATE_TOO_YOUNG";
    if (age > MAX_APPLICANT_AGE) return "BIRTH_DATE_INVALID";
    return null;
  }

  function isValidBirthDate(value, nowMs) {
    return checkBirthDate(value, nowMs) === null;
  }

  function validateApplicantFields(fields, nowMs) {
    var jobId = cleanText(fields.jobId);
    var firstName = cleanText(fields.firstName);
    var lastName = cleanText(fields.lastName);
    var birthDate = cleanText(fields.birthDate);
    var education = cleanText(fields.education);
    var major = cleanText(fields.major);
    var email = cleanText(fields.email);
    var phone = cleanText(fields.phone);

    if (!jobId || jobId.length > MAX_JOB_ID_LENGTH || hasControlChars(jobId)) {
      return { ok: false, status: 409, messageCode: "JOB_UNAVAILABLE", field: "jobId" };
    }
    if (!firstName || firstName.length > MAX_NAME_LENGTH || hasControlChars(firstName)) {
      return { ok: false, status: 400, messageCode: !firstName ? "FIRST_NAME_REQUIRED" : "FIRST_NAME_INVALID", field: "firstName" };
    }
    if (!lastName || lastName.length > MAX_NAME_LENGTH || hasControlChars(lastName)) {
      return { ok: false, status: 400, messageCode: !lastName ? "LAST_NAME_REQUIRED" : "LAST_NAME_INVALID", field: "lastName" };
    }
    if (!birthDate) {
      return { ok: false, status: 400, messageCode: "BIRTH_DATE_REQUIRED", field: "birthDate" };
    }
    var birthDateError = checkBirthDate(birthDate, nowMs);
    if (birthDateError) {
      return { ok: false, status: 400, messageCode: birthDateError, field: "birthDate" };
    }
    if (!findEducationLevel(education)) {
      return { ok: false, status: 400, messageCode: "EDUCATION_REQUIRED", field: "education" };
    }
    if (!major || major.length > MAX_MAJOR_LENGTH || hasControlChars(major)) {
      return { ok: false, status: 400, messageCode: !major ? "MAJOR_REQUIRED" : "MAJOR_INVALID", field: "major" };
    }
    if (!email || email.length > MAX_EMAIL_LENGTH || hasControlChars(email) || !EMAIL_REGEX.test(email)) {
      return { ok: false, status: 400, messageCode: !email ? "EMAIL_REQUIRED" : "EMAIL_INVALID", field: "email" };
    }
    if (!phone) {
      return { ok: false, status: 400, messageCode: "PHONE_REQUIRED", field: "phone" };
    }
    var digitsCount = phone.replace(/\D/g, "").length;
    if (
      phone.length > MAX_PHONE_LENGTH ||
      hasControlChars(phone) ||
      !PHONE_ALLOWED_REGEX.test(phone) ||
      digitsCount < 9 ||
      digitsCount > 15
    ) {
      return { ok: false, status: 400, messageCode: "PHONE_INVALID", field: "phone" };
    }

    return {
      ok: true,
      data: {
        jobId: jobId,
        firstName: firstName,
        lastName: lastName,
        birthDate: birthDate,
        education: education,
        major: major,
        email: email,
        phone: phone
      }
    };
  }

  // Lenient PDF check, matching what common readers (Acrobat, Chrome) accept.
  // The file is only forwarded as an email attachment and never parsed or rendered here,
  // so a full structural parse adds false rejections (e.g. slightly-off xref offsets) without
  // real security value. Attachment scanning is done by Microsoft 365 on delivery.
  var PDF_HEADER_WINDOW = 1024;

  function findPdfHeader(bytes) {
    if (!bytes || bytes.length < 8) return -1;
    var end = Math.min(bytes.length - 8, PDF_HEADER_WINDOW);
    for (var i = 0; i <= end; i += 1) {
      // "%PDF-1.x" or "%PDF-2.x"
      if (
        bytes[i] === 0x25 &&
        bytes[i + 1] === 0x50 &&
        bytes[i + 2] === 0x44 &&
        bytes[i + 3] === 0x46 &&
        bytes[i + 4] === 0x2d &&
        (bytes[i + 5] === 0x31 || bytes[i + 5] === 0x32) &&
        bytes[i + 6] === 0x2e &&
        bytes[i + 7] >= 0x30 &&
        bytes[i + 7] <= 0x39
      ) {
        return i;
      }
    }
    return -1;
  }

  function isPdfMagicBytes(bytes) {
    return findPdfHeader(bytes) !== -1;
  }

  function validatePdfStructure(bytes) {
    var header = findPdfHeader(bytes);
    if (header === -1) return { ok: false, reason: "INVALID_PDF_HEADER" };
    if (bytes.length < 64 || bytes.length > MAX_RESUME_BYTES) return { ok: false, reason: "INVALID_PDF_SIZE" };
    var text = new TextDecoder("latin1").decode(bytes);
    var eofIdx = text.lastIndexOf("%%EOF");
    if (eofIdx === -1 || eofIdx <= header) return { ok: false, reason: "MISSING_EOF" };
    if (!/\d+\s+\d+\s+obj\b/.test(text.slice(header, eofIdx))) {
      return { ok: false, reason: "NO_OBJECTS" };
    }
    return { ok: true };
  }

  async function validatePdfDocument(bytes) {
    return validatePdfStructure(bytes);
  }


  function resumeExtension(name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(typeof name === "string" ? name.trim() : "");
    var ext = m ? m[1].toLowerCase() : "";
    return Object.prototype.hasOwnProperty.call(RESUME_TYPES, ext) ? ext : "";
  }

  function sanitizeResumeFilename(rawName, kind) {
    var ext = kind || resumeExtension(rawName) || "pdf";
    var name = typeof rawName === "string" ? rawName : "";
    name = name.replace(/\\/g, "/").split("/").pop() || "";
    name = name.replace(/\.[A-Za-z0-9]+$/, "");
    name = name
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[._-]+|[._-]+$/g, "");

    if (!name) {
      name = "resume";
    }
    var maxBaseLen = MAX_FILENAME_LENGTH - (ext.length + 1);
    if (name.length > maxBaseLen) {
      name = name.slice(0, maxBaseLen).replace(/[._-]+$/g, "") || "resume";
    }
    return name + "." + ext;
  }

  function sanitizePdfFilename(rawName) {
    return sanitizeResumeFilename(rawName, "pdf");
  }

  // Checks name, browser MIME type and size. On success returns { ok: true, kind: "pdf" | "docx" | "doc" }.
  function validateResumeMetadata(fileInfo) {
    if (!fileInfo) {
      return { ok: false, status: 400, messageCode: "RESUME_REQUIRED", field: "resume" };
    }
    var name = typeof fileInfo.name === "string" ? fileInfo.name.trim() : "";
    var type = typeof fileInfo.type === "string" ? fileInfo.type.trim().toLowerCase() : "";
    var size = typeof fileInfo.size === "number" ? fileInfo.size : -1;

    if (!name || size < 0) {
      return { ok: false, status: 400, messageCode: "RESUME_REQUIRED", field: "resume" };
    }
    if (size === 0) {
      return { ok: false, status: 400, messageCode: "RESUME_EMPTY", field: "resume" };
    }
    if (size > MAX_RESUME_BYTES) {
      return { ok: false, status: 413, messageCode: "RESUME_TOO_LARGE", field: "resume" };
    }
    var kind = resumeExtension(name);
    var mimeAcceptable =
      kind && (type === "" || type === "application/octet-stream" || RESUME_TYPES[kind].mime.indexOf(type) !== -1);
    if (!kind || !mimeAcceptable) {
      return { ok: false, status: 415, messageCode: "RESUME_INVALID_TYPE", field: "resume" };
    }
    return { ok: true, kind: kind };
  }

  function validatePdfMetadata(fileInfo) {
    var res = validateResumeMetadata(fileInfo);
    if (res.ok && res.kind !== "pdf") {
      return { ok: false, status: 415, messageCode: "RESUME_INVALID_TYPE", field: "resume" };
    }
    return res;
  }

  function startsWithBytes(bytes, sig) {
    if (!bytes || bytes.length < sig.length) return false;
    for (var i = 0; i < sig.length; i += 1) {
      if (bytes[i] !== sig[i]) return false;
    }
    return true;
  }

  // Finds an ASCII (or UTF-16LE when wide=true) string anywhere in the bytes.
  function containsText(bytes, text, wide) {
    var step = wide ? 2 : 1;
    var n = text.length * step;
    outer: for (var i = 0; i + n <= bytes.length; i += 1) {
      for (var j = 0; j < text.length; j += 1) {
        if (bytes[i + j * step] !== text.charCodeAt(j)) continue outer;
        if (wide && bytes[i + j * step + 1] !== 0) continue outer;
      }
      return true;
    }
    return false;
  }

  var MAX_ZIP_ENTRIES = 2000;
  var MAX_ZIP_PART_BYTES = 8 * 1024 * 1024; // per inflated XML part we inspect
  var MAX_ZIP_TOTAL_INFLATED = 40 * 1024 * 1024;

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  // Reads the ZIP central directory. Returns null for anything malformed or ZIP64.
  function readZipEntries(bytes) {
    var len = bytes.length;
    var eocd = -1;
    for (var i = len - 22; i >= 0 && i >= len - 22 - 65535; i -= 1) {
      if (u32(bytes, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return null;
    var count = u16(bytes, eocd + 10);
    var cdSize = u32(bytes, eocd + 12);
    var cdOffset = u32(bytes, eocd + 16);
    if (count === 0xffff || cdOffset === 0xffffffff || count > MAX_ZIP_ENTRIES) return null;
    if (cdOffset + cdSize > len) return null;
    var entries = [];
    var p = cdOffset;
    for (var n = 0; n < count; n += 1) {
      if (p + 46 > len || u32(bytes, p) !== 0x02014b50) return null;
      var method = u16(bytes, p + 10);
      var compSize = u32(bytes, p + 20);
      var nameLen = u16(bytes, p + 28);
      var extraLen = u16(bytes, p + 30);
      var commentLen = u16(bytes, p + 32);
      var localOffset = u32(bytes, p + 42);
      if (p + 46 + nameLen > len) return null;
      var name = "";
      for (var k = 0; k < nameLen; k += 1) name += String.fromCharCode(bytes[p + 46 + k]);
      entries.push({ name: name, method: method, compSize: compSize, localOffset: localOffset });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  async function readZipEntryText(bytes, entry, budget) {
    var lo = entry.localOffset;
    if (lo + 30 > bytes.length || u32(bytes, lo) !== 0x04034b50) throw new Error("ZIP_LOCAL_HEADER");
    var start = lo + 30 + u16(bytes, lo + 26) + u16(bytes, lo + 28);
    var end = start + entry.compSize;
    if (end > bytes.length) throw new Error("ZIP_TRUNCATED");
    var data = bytes.subarray(start, end);
    var out;
    if (entry.method === 0) {
      out = data;
    } else if (entry.method === 8) {
      out = await decompressBounded("deflate-raw", data, MAX_ZIP_PART_BYTES, budget);
    } else {
      throw new Error("ZIP_METHOD");
    }
    var text = "";
    for (var i = 0; i < out.length; i += 0x8000) {
      text += String.fromCharCode.apply(null, out.subarray(i, Math.min(i + 0x8000, out.length)));
    }
    return text;
  }

  async function decompressBounded(format, data, maxBytes, budget) {
    if (typeof DecompressionStream !== "function") throw new Error("DECOMPRESSION_UNAVAILABLE");
    var ds = new DecompressionStream(format);
    var writer = ds.writable.getWriter();
    var writePromise = writer.write(data).then(function () { return writer.close(); });
    writePromise.catch(function () {});
    var reader = ds.readable.getReader();
    var chunks = [];
    var total = 0;
    while (true) {
      var step = await reader.read();
      if (step.done) break;
      if (!step.value || step.value.byteLength === 0) continue;
      total += step.value.byteLength;
      budget.total += step.value.byteLength;
      if (total > maxBytes || budget.total > MAX_ZIP_TOTAL_INFLATED) {
        try { await reader.cancel("limit"); } catch (e) { /* ignore */ }
        throw new Error("DECOMPRESSED_LIMIT_EXCEEDED");
      }
      chunks.push(step.value);
    }
    await writePromise;
    var out = new Uint8Array(total);
    var offset = 0;
    for (var c = 0; c < chunks.length; c += 1) {
      out.set(chunks[c], offset);
      offset += chunks[c].byteLength;
    }
    return out;
  }

  // DOCX: refuse macros, embedded/ActiveX objects, external (non-hyperlink) relationships
  // such as remote templates, and DDE / INCLUDETEXT field codes.
  async function inspectDocx(bytes) {
    if (!startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) return { ok: false, messageCode: "RESUME_INVALID_TYPE" };
    var entries = readZipEntries(bytes);
    if (!entries) return { ok: false, messageCode: "RESUME_INVALID_TYPE" };
    var hasDocument = false;
    for (var i = 0; i < entries.length; i += 1) {
      var lower = entries[i].name.toLowerCase();
      if (lower === "word/document.xml") hasDocument = true;
      if (lower.indexOf("vbaproject") !== -1 || lower.indexOf("vbadata") !== -1) return { ok: false, messageCode: "RESUME_HAS_MACROS" };
      if (lower.indexOf("word/embeddings/") === 0 || lower.indexOf("activex") !== -1) {
        return { ok: false, messageCode: "RESUME_ACTIVE_CONTENT" };
      }
    }
    if (!hasDocument) return { ok: false, messageCode: "RESUME_INVALID_TYPE" };

    var budget = { total: 0 };
    try {
      for (var j = 0; j < entries.length; j += 1) {
        var name = entries[j].name.toLowerCase();
        if (/\.rels$/.test(name)) {
          var rels = await readZipEntryText(bytes, entries[j], budget);
          var relTags = rels.match(/<Relationship\b[^>]*>/gi) || [];
          for (var r = 0; r < relTags.length; r += 1) {
            var tag = relTags[r];
            if (/TargetMode\s*=\s*["']External["']/i.test(tag) && !/Type\s*=\s*["'][^"']*\/hyperlink["']/i.test(tag)) {
              return { ok: false, messageCode: "RESUME_ACTIVE_CONTENT" };
            }
          }
        } else if (/^word\/[^/]+\.xml$/.test(name)) {
          var xml = await readZipEntryText(bytes, entries[j], budget);
          if (/<w:instrText\b[^>]*>\s*(DDE|DDEAUTO|INCLUDETEXT)\b/i.test(xml) || /\bw:instr\s*=\s*["']\s*(DDE|DDEAUTO|INCLUDETEXT)\b/i.test(xml)) {
            return { ok: false, messageCode: "RESUME_ACTIVE_CONTENT" };
          }
        }
      }
    } catch (e) {
      return { ok: false, messageCode: "RESUME_INVALID_TYPE" };
    }
    return { ok: true };
  }

  // Content check that the bytes really are the claimed format. Word files with macros are refused.
  // Returns { ok: true } or { ok: false, messageCode }.
  async function validateResumeDocument(bytes, kind) {
    if (!bytes || bytes.length === 0) return { ok: false, messageCode: "RESUME_EMPTY" };
    if (bytes.length > MAX_RESUME_BYTES) return { ok: false, messageCode: "RESUME_TOO_LARGE" };

    if (kind === "pdf") {
      if (!isPdfMagicBytes(bytes)) return { ok: false, messageCode: "RESUME_INVALID_TYPE" };
      var pdf = await validatePdfDocument(bytes);
      return pdf.ok ? { ok: true } : { ok: false, messageCode: "RESUME_INVALID_TYPE" };
    }

    if (kind === "docx") {
      return inspectDocx(bytes);
    }

    if (kind === "doc") {
      // OLE compound file holding a "WordDocument" stream; directory names are UTF-16LE.
      if (!startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
        return { ok: false, messageCode: "RESUME_INVALID_TYPE" };
      }
      if (!containsText(bytes, "WordDocument", true)) return { ok: false, messageCode: "RESUME_INVALID_TYPE" };
      if (containsText(bytes, "Macros", true) || containsText(bytes, "_VBA_PROJECT", true)) {
        return { ok: false, messageCode: "RESUME_HAS_MACROS" };
      }
      // Embedded OLE objects live in the "ObjectPool" storage; DDE fields auto-run external programs.
      if (
        containsText(bytes, "ObjectPool", true) ||
        containsText(bytes, "DDEAUTO", false) || containsText(bytes, "DDEAUTO", true) ||
        containsText(bytes, " DDE ", false) || containsText(bytes, " DDE ", true)
      ) {
        return { ok: false, messageCode: "RESUME_ACTIVE_CONTENT" };
      }
      return { ok: true };
    }

    return { ok: false, messageCode: "RESUME_INVALID_TYPE" };
  }

  return {
    MAX_RESUME_BYTES: MAX_RESUME_BYTES,
    MAX_REQUEST_BYTES: MAX_REQUEST_BYTES,
    MAX_JOB_ID_LENGTH: MAX_JOB_ID_LENGTH,
    MAX_NAME_LENGTH: MAX_NAME_LENGTH,
    MAX_EMAIL_LENGTH: MAX_EMAIL_LENGTH,
    MAX_PHONE_LENGTH: MAX_PHONE_LENGTH,
    MAX_FILENAME_LENGTH: MAX_FILENAME_LENGTH,
    MAX_MAJOR_LENGTH: MAX_MAJOR_LENGTH,
    GENERAL_JOB_ID: GENERAL_JOB_ID,
    GENERAL_JOB_TITLE: GENERAL_JOB_TITLE,
    EDUCATION_LEVELS: EDUCATION_LEVELS,
    findEducationLevel: findEducationLevel,
    isValidBirthDate: isValidBirthDate,
    isJobOpen: isJobOpen,
    getOpenJobs: getOpenJobs,
    findOpenJobById: findOpenJobById,
    validateApplicantFields: validateApplicantFields,
    validatePdfMetadata: validatePdfMetadata,
    validateResumeMetadata: validateResumeMetadata,
    validateResumeDocument: validateResumeDocument,
    sanitizeResumeFilename: sanitizeResumeFilename,
    RESUME_TYPES: RESUME_TYPES,
    RESUME_ACCEPT: RESUME_ACCEPT,
    MIN_APPLICANT_AGE: MIN_APPLICANT_AGE,
    MAX_APPLICANT_AGE: MAX_APPLICANT_AGE,
    checkBirthDate: checkBirthDate,
    isPdfMagicBytes: isPdfMagicBytes,
    validatePdfStructure: validatePdfStructure,
    validatePdfDocument: validatePdfDocument,
    sanitizePdfFilename: sanitizePdfFilename
  };
});
