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

  var MAX_XREF_ENTRIES = 50000;
  var MAX_XREF_HOPS = 16;
  var MAX_DECOMPRESSED_STREAM_BYTES = 4 * 1024 * 1024;
  var MAX_TOTAL_DECOMPRESSED_BYTES = 8 * 1024 * 1024;
  var MAX_OBJSTM_COUNT = 64;
  var MAX_PAGE_TREE_DEPTH = 32;
  var MAX_PAGE_TREE_NODES = 10000;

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

  function isPdfMagicBytes(bytes) {
    if (!bytes || bytes.length < 8) return false;
    // "%PDF-1.x" or "%PDF-2.x"
    return (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d &&
      (bytes[5] === 0x31 || bytes[5] === 0x32) &&
      bytes[6] === 0x2e &&
      bytes[7] >= 0x30 &&
      bytes[7] <= 0x39
    );
  }

  function isPdfWhitespace(code) {
    return (
      code === 32 ||
      code === 9 ||
      code === 10 ||
      code === 13 ||
      code === 12 ||
      code === 0
    );
  }

  function isPdfDelimiter(code) {
    return (
      code === 40 || // (
      code === 41 || // )
      code === 60 || // <
      code === 62 || // >
      code === 91 || // [
      code === 93 || // ]
      code === 123 || // {
      code === 125 || // }
      code === 47 || // /
      code === 37 // %
    );
  }

  function skipWsAndComments(text, pos, limit) {
    var len = typeof limit === "number" ? Math.min(text.length, limit) : text.length;
    while (pos < len) {
      var ch = text.charCodeAt(pos);
      if (isPdfWhitespace(ch)) {
        pos += 1;
      } else if (ch === 37) {
        pos += 1;
        while (pos < len && text.charCodeAt(pos) !== 10 && text.charCodeAt(pos) !== 13) {
          pos += 1;
        }
      } else {
        break;
      }
    }
    return pos;
  }

  function skipLiteralString(text, pos, limit) {
    var len = typeof limit === "number" ? Math.min(text.length, limit) : text.length;
    var depth = 1;
    pos += 1;
    while (pos < len && depth > 0) {
      var ch = text.charCodeAt(pos);
      if (ch === 92) {
        pos += 2;
      } else if (ch === 40) {
        depth += 1;
        pos += 1;
      } else if (ch === 41) {
        depth -= 1;
        pos += 1;
      } else {
        pos += 1;
      }
    }
    return depth === 0 ? pos : -1;
  }

  function skipHexString(text, pos, limit) {
    var len = typeof limit === "number" ? Math.min(text.length, limit) : text.length;
    pos += 1;
    while (pos < len) {
      var ch = text.charCodeAt(pos);
      if (ch === 62) {
        return pos + 1;
      }
      var isHex =
        (ch >= 48 && ch <= 57) || // 0-9
        (ch >= 65 && ch <= 70) || // A-F
        (ch >= 97 && ch <= 102); // a-f
      if (!isHex && !isPdfWhitespace(ch)) {
        return -1;
      }
      pos += 1;
    }
    return -1;
  }

  function readToken(text, pos, limit) {
    var len = typeof limit === "number" ? Math.min(text.length, limit) : text.length;
    var start = pos;
    while (pos < len) {
      var ch = text.charCodeAt(pos);
      if (isPdfWhitespace(ch) || isPdfDelimiter(ch)) {
        break;
      }
      pos += 1;
    }
    return { token: text.slice(start, pos), nextPos: pos };
  }

  function skipDict(text, pos, limit) {
    var len = typeof limit === "number" ? Math.min(text.length, limit) : text.length;
    var depth = 0;
    while (pos < len) {
      pos = skipWsAndComments(text, pos, len);
      if (pos >= len) return -1;
      var ch = text.charCodeAt(pos);
      if (ch === 40) {
        pos = skipLiteralString(text, pos, len);
        if (pos === -1) return -1;
      } else if (ch === 60 && text.charCodeAt(pos + 1) === 60) {
        depth += 1;
        pos += 2;
      } else if (ch === 60) {
        pos = skipHexString(text, pos, len);
        if (pos === -1) return -1;
      } else if (ch === 62 && text.charCodeAt(pos + 1) === 62) {
        depth -= 1;
        pos += 2;
        if (depth === 0) return pos;
      } else if (ch === 47) {
        pos += 1;
        pos = readToken(text, pos, len).nextPos;
      } else if (isPdfDelimiter(ch)) {
        pos += 1;
      } else {
        pos = readToken(text, pos, len).nextPos;
      }
    }
    return -1;
  }

  function skipArray(text, pos, limit) {
    var len = typeof limit === "number" ? Math.min(text.length, limit) : text.length;
    var depth = 0;
    while (pos < len) {
      pos = skipWsAndComments(text, pos, len);
      if (pos >= len) return -1;
      var ch = text.charCodeAt(pos);
      if (ch === 40) {
        pos = skipLiteralString(text, pos, len);
        if (pos === -1) return -1;
      } else if (ch === 60 && text.charCodeAt(pos + 1) === 60) {
        pos = skipDict(text, pos, len);
        if (pos === -1) return -1;
      } else if (ch === 60) {
        pos = skipHexString(text, pos, len);
        if (pos === -1) return -1;
      } else if (ch === 91) {
        depth += 1;
        pos += 1;
      } else if (ch === 93) {
        depth -= 1;
        pos += 1;
        if (depth === 0) return pos;
      } else if (ch === 47) {
        pos += 1;
        pos = readToken(text, pos, len).nextPos;
      } else if (isPdfDelimiter(ch)) {
        pos += 1;
      } else {
        pos = readToken(text, pos, len).nextPos;
      }
    }
    return -1;
  }

  /**
   * Extract top-level key -> raw slice map from a PDF dictionary string `<< ... >>`.
   * Ignores nested dicts, arrays, literal strings, hex strings, and comments when matching keys.
   */
  function extractDictEntries(dictText) {
    var entries = Object.create(null);
    if (!dictText) return entries;
    var pos = skipWsAndComments(dictText, 0, dictText.length);
    if (dictText.slice(pos, pos + 2) !== "<<") return entries;
    pos += 2;
    var len = dictText.length;

    while (pos < len) {
      pos = skipWsAndComments(dictText, pos, len);
      if (pos >= len) break;
      if (dictText.charCodeAt(pos) === 62 && dictText.charCodeAt(pos + 1) === 62) {
        break;
      }
      if (dictText.charCodeAt(pos) !== 47) {
        // Unexpected non-name key token; skip safely
        var skip = readToken(dictText, pos, len);
        pos = skip.nextPos > pos ? skip.nextPos : pos + 1;
        continue;
      }
      pos += 1;
      var keyRes = readToken(dictText, pos, len);
      var key = keyRes.token;
      pos = skipWsAndComments(dictText, keyRes.nextPos, len);
      if (pos >= len) break;

      var valStart = pos;
      var ch = dictText.charCodeAt(pos);
      if (ch === 40) {
        pos = skipLiteralString(dictText, pos, len);
      } else if (ch === 60 && dictText.charCodeAt(pos + 1) === 60) {
        pos = skipDict(dictText, pos, len);
      } else if (ch === 60) {
        pos = skipHexString(dictText, pos, len);
      } else if (ch === 91) {
        pos = skipArray(dictText, pos, len);
      } else if (ch === 47) {
        pos = readToken(dictText, pos + 1, len).nextPos;
      } else {
        // Number, boolean, null, or indirect ref "N G R"
        var t1 = readToken(dictText, pos, len);
        pos = t1.nextPos;
        if (/^\d+$/.test(t1.token)) {
          var p2 = skipWsAndComments(dictText, pos, len);
          var t2 = readToken(dictText, p2, len);
          var p3 = skipWsAndComments(dictText, t2.nextPos, len);
          var t3 = readToken(dictText, p3, len);
          if (/^\d+$/.test(t2.token) && t3.token === "R") {
            pos = t3.nextPos;
          }
        }
      }
      if (pos === -1) break;
      if (key) {
        entries[key] = dictText.slice(valStart, pos).trim();
      }
    }
    return entries;
  }

  function parseIndirectRef(val) {
    if (!val) return null;
    var m = val.match(/^(\d+)\s+(\d+)\s+R$/);
    if (!m) return null;
    return { objNum: Number(m[1]), gen: Number(m[2]) };
  }

  function parseIntValue(val) {
    if (!val) return null;
    var m = val.match(/^-?\d+$/);
    return m ? Number(m[0]) : null;
  }

  function parseNameValue(val) {
    if (!val) return null;
    var m = val.match(/^\/([^\s()<>\[\]{}\/%]+)$/);
    return m ? m[1] : null;
  }

  function parseIntArray(val) {
    if (!val || val[0] !== "[" || val[val.length - 1] !== "]") return null;
    var inner = val.slice(1, -1).trim();
    if (!inner) return [];
    var parts = inner.split(/\s+/);
    var out = [];
    for (var i = 0; i < parts.length; i += 1) {
      if (!/^\d+$/.test(parts[i])) return null;
      out.push(Number(parts[i]));
    }
    return out;
  }

  function parseRefArray(val) {
    if (!val || val[0] !== "[" || val[val.length - 1] !== "]") return null;
    var inner = val.slice(1, -1);
    var refs = [];
    var pos = 0;
    var len = inner.length;
    while (pos < len) {
      pos = skipWsAndComments(inner, pos, len);
      if (pos >= len) break;
      var t1 = readToken(inner, pos, len);
      var p2 = skipWsAndComments(inner, t1.nextPos, len);
      var t2 = readToken(inner, p2, len);
      var p3 = skipWsAndComments(inner, t2.nextPos, len);
      var t3 = readToken(inner, p3, len);
      if (!/^\d+$/.test(t1.token) || !/^\d+$/.test(t2.token) || t3.token !== "R") {
        return null;
      }
      refs.push({ objNum: Number(t1.token), gen: Number(t2.token) });
      pos = t3.nextPos;
    }
    return refs;
  }

  function scanIndirectObjectBody(text, pos, limit) {
    var len = typeof limit === "number" ? Math.min(text.length, limit) : text.length;
    var dictDepth = 0;
    var arrayDepth = 0;
    var sawLengthKey = false;
    var directStreamLength = null;
    var primaryDictStart = -1;
    var primaryDictEnd = -1;
    var streamStart = -1;
    var streamLength = -1;
    var hasStream = false;

    while (pos < len) {
      pos = skipWsAndComments(text, pos, len);
      if (pos >= len) return null;
      var ch = text.charCodeAt(pos);

      if (ch === 40) {
        sawLengthKey = false;
        pos = skipLiteralString(text, pos, len);
        if (pos === -1) return null;
        continue;
      }

      if (ch === 60 && text.charCodeAt(pos + 1) === 60) {
        sawLengthKey = false;
        if (dictDepth === 0 && arrayDepth === 0 && primaryDictStart === -1) {
          primaryDictStart = pos;
        }
        dictDepth += 1;
        pos += 2;
        continue;
      }

      if (ch === 60) {
        sawLengthKey = false;
        pos = skipHexString(text, pos, len);
        if (pos === -1) return null;
        continue;
      }

      if (ch === 62 && text.charCodeAt(pos + 1) === 62) {
        if (dictDepth === 0) return null;
        sawLengthKey = false;
        dictDepth -= 1;
        pos += 2;
        if (dictDepth === 0 && arrayDepth === 0 && primaryDictStart !== -1 && primaryDictEnd === -1) {
          primaryDictEnd = pos;
        }
        continue;
      }

      if (ch === 91) { // '['
        sawLengthKey = false;
        arrayDepth += 1;
        pos += 1;
        continue;
      }

      if (ch === 93) { // ']'
        if (arrayDepth === 0) return null;
        sawLengthKey = false;
        arrayDepth -= 1;
        pos += 1;
        continue;
      }

      if (ch === 47) {
        pos += 1;
        var nameRes = readToken(text, pos, len);
        pos = nameRes.nextPos;
        sawLengthKey = dictDepth === 1 && arrayDepth === 0 && nameRes.token === "Length";
        continue;
      }

      if (isPdfDelimiter(ch)) {
        sawLengthKey = false;
        pos += 1;
        continue;
      }

      var tokRes = readToken(text, pos, len);
      var tok = tokRes.token;
      pos = tokRes.nextPos;

      if (sawLengthKey && /^\d+$/.test(tok)) {
        var lookPos = skipWsAndComments(text, pos, len);
        var genRes = readToken(text, lookPos, len);
        var rPos = skipWsAndComments(text, genRes.nextPos, len);
        var rRes = readToken(text, rPos, len);
        if (!(/^\d+$/.test(genRes.token) && rRes.token === "R")) {
          directStreamLength = Number(tok);
        }
        sawLengthKey = false;
        continue;
      }
      sawLengthKey = false;

      if (dictDepth === 0 && arrayDepth === 0 && tok === "stream") {
        if (text.charCodeAt(pos) === 13 && text.charCodeAt(pos + 1) === 10) {
          pos += 2;
        } else if (text.charCodeAt(pos) === 10 || text.charCodeAt(pos) === 13) {
          pos += 1;
        } else {
          return null;
        }

        hasStream = true;
        streamStart = pos;
        var jumped = false;
        if (directStreamLength !== null && pos + directStreamLength <= len) {
          var afterBytes = skipWsAndComments(text, pos + directStreamLength, len);
          var endStreamCheck = readToken(text, afterBytes, len);
          if (endStreamCheck.token === "endstream") {
            streamLength = directStreamLength;
            pos = endStreamCheck.nextPos;
            jumped = true;
          }
        }

        if (!jumped) {
          var endStreamRegex = /(?:\r\n|\r|\n)[ \t]*endstream(?=\s)/g;
          endStreamRegex.lastIndex = pos;
          var match = endStreamRegex.exec(text.slice(0, len));
          if (!match) return null;
          streamLength = match.index - streamStart;
          pos = match.index + match[0].length;
        }
        directStreamLength = null;
        continue;
      }

      if (dictDepth === 0 && arrayDepth === 0 && tok === "endobj") {
        var dictText =
          primaryDictStart !== -1 && primaryDictEnd !== -1
            ? text.slice(primaryDictStart, primaryDictEnd)
            : "";
        return {
          nextPos: pos,
          dictText: dictText,
          hasStream: hasStream,
          streamStart: streamStart,
          streamLength: streamLength
        };
      }
    }

    return null;
  }

  function parseClassicXrefSection(text, pos, eofIdx, objectsByOffset, xrefMap) {
    var tok = readToken(text, pos, eofIdx);
    if (tok.token !== "xref") {
      return { ok: false, reason: "INVALID_XREF_TARGET" };
    }
    pos = tok.nextPos;

    var entryCount = 0;
    while (pos < eofIdx) {
      pos = skipWsAndComments(text, pos, eofIdx);
      if (pos >= eofIdx) {
        return { ok: false, reason: "MISSING_TRAILER" };
      }
      var t1 = readToken(text, pos, eofIdx);
      if (t1.token === "trailer") {
        pos = skipWsAndComments(text, t1.nextPos, eofIdx);
        if (text.slice(pos, pos + 2) !== "<<") {
          return { ok: false, reason: "INVALID_TRAILER_DICT" };
        }
        var dictEnd = skipDict(text, pos, eofIdx);
        if (dictEnd === -1) {
          return { ok: false, reason: "UNCLOSED_TRAILER_DICT" };
        }
        var trailerText = text.slice(pos, dictEnd);
        return {
          ok: true,
          nextPos: dictEnd,
          trailerEntries: extractDictEntries(trailerText)
        };
      }

      if (!/^\d+$/.test(t1.token)) {
        return { ok: false, reason: "CORRUPT_XREF_SUBSECTION" };
      }
      var startObj = Number(t1.token);
      var pCount = skipWsAndComments(text, t1.nextPos, eofIdx);
      var tCount = readToken(text, pCount, eofIdx);
      if (!/^\d+$/.test(tCount.token)) {
        return { ok: false, reason: "CORRUPT_XREF_SUBSECTION" };
      }
      var count = Number(tCount.token);
      if (entryCount + count > MAX_XREF_ENTRIES) {
        return { ok: false, reason: "XREF_LIMIT_EXCEEDED" };
      }
      pos = tCount.nextPos;

      for (var i = 0; i < count; i += 1) {
        pos = skipWsAndComments(text, pos, eofIdx);
        var offTok = readToken(text, pos, eofIdx);
        var pGen = skipWsAndComments(text, offTok.nextPos, eofIdx);
        var genTok = readToken(text, pGen, eofIdx);
        var pFlag = skipWsAndComments(text, genTok.nextPos, eofIdx);
        var flagTok = readToken(text, pFlag, eofIdx);

        if (
          !/^\d+$/.test(offTok.token) ||
          !/^\d+$/.test(genTok.token) ||
          (flagTok.token !== "n" && flagTok.token !== "f")
        ) {
          return { ok: false, reason: "CORRUPT_XREF_ENTRY" };
        }

        var objNum = startObj + i;
        var offset = Number(offTok.token);
        var gen = Number(genTok.token);
        pos = flagTok.nextPos;

        if (flagTok.token === "n" && objNum > 0) {
          var targetObj = objectsByOffset[offset];
          if (!targetObj || targetObj.objNum !== objNum || targetObj.gen !== gen) {
            return { ok: false, reason: "CORRUPT_XREF_TARGET" };
          }
          if (!xrefMap[objNum]) {
            xrefMap[objNum] = { type: 1, offset: offset, gen: gen };
          }
        } else if (flagTok.token === "f" && !xrefMap[objNum]) {
          xrefMap[objNum] = { type: 0, offset: offset, gen: gen };
        }
        entryCount += 1;
      }
    }

    return { ok: false, reason: "MISSING_TRAILER" };
  }

  function validatePageTree(resolvedObjects, rootRef) {
    if (!rootRef) {
      return { ok: false, reason: "MISSING_ROOT_REF" };
    }
    var catalog = resolvedObjects[rootRef.objNum];
    if (!catalog || catalog.gen !== rootRef.gen) {
      return { ok: false, reason: "MISSING_CATALOG_OBJECT" };
    }
    var catEntries = extractDictEntries(catalog.dictText);
    if (parseNameValue(catEntries.Type) !== "Catalog") {
      return { ok: false, reason: "INVALID_CATALOG_TYPE" };
    }
    var pagesRef = parseIndirectRef(catEntries.Pages);
    if (!pagesRef) {
      return { ok: false, reason: "MISSING_CATALOG_PAGES" };
    }

    var visited = Object.create(null);
    var nodeCount = 0;

    function walkPages(ref, depth) {
      if (depth > MAX_PAGE_TREE_DEPTH) {
        return { ok: false, reason: "PAGE_TREE_TOO_DEEP" };
      }
      if (visited[ref.objNum]) {
        return { ok: false, reason: "PAGE_TREE_CYCLE" };
      }
      visited[ref.objNum] = true;
      nodeCount += 1;
      if (nodeCount > MAX_PAGE_TREE_NODES) {
        return { ok: false, reason: "PAGE_TREE_TOO_LARGE" };
      }

      var node = resolvedObjects[ref.objNum];
      if (!node || node.gen !== ref.gen) {
        return { ok: false, reason: "MISSING_PAGE_TREE_NODE" };
      }
      var entries = extractDictEntries(node.dictText);
      var nodeType = parseNameValue(entries.Type);

      if (nodeType === "Page") {
        if (depth === 0) {
          return { ok: false, reason: "ROOT_PAGES_NOT_PAGES" };
        }
        return { ok: true, count: 1 };
      }

      if (nodeType !== "Pages") {
        return { ok: false, reason: "INVALID_PAGE_TREE_NODE_TYPE" };
      }

      var kids = parseRefArray(entries.Kids);
      var declaredCount = parseIntValue(entries.Count);
      if (!kids || kids.length === 0 || declaredCount === null || declaredCount < 1) {
        return { ok: false, reason: "INVALID_PAGES_KIDS_OR_COUNT" };
      }

      var sum = 0;
      for (var i = 0; i < kids.length; i += 1) {
        var childRes = walkPages(kids[i], depth + 1);
        if (!childRes.ok) return childRes;
        sum += childRes.count;
      }

      if (sum !== declaredCount) {
        return { ok: false, reason: "PAGE_COUNT_MISMATCH" };
      }

      return { ok: true, count: sum };
    }

    var treeRes = walkPages(pagesRef, 0);
    if (!treeRes.ok) return treeRes;
    if (treeRes.count < 1) {
      return { ok: false, reason: "NO_PAGES" };
    }
    return { ok: true };
  }

  function parsePdfBase(bytes) {
    if (!isPdfMagicBytes(bytes)) {
      return { ok: false, reason: "INVALID_PDF_HEADER" };
    }
    if (bytes.length < 64 || bytes.length > MAX_RESUME_BYTES) {
      return { ok: false, reason: "INVALID_PDF_SIZE" };
    }

    var text = new TextDecoder("latin1").decode(bytes);
    var eofIdx = text.lastIndexOf("%%EOF");
    if (eofIdx === -1) {
      return { ok: false, reason: "MISSING_EOF" };
    }

    var preEofWindowStart = Math.max(0, eofIdx - 128);
    var preEofSlice = text.slice(preEofWindowStart, eofIdx);
    var startxrefMatch = preEofSlice.match(/startxref\s+(\d+)\s*$/);
    if (!startxrefMatch) {
      return { ok: false, reason: "MISSING_STARTXREF" };
    }

    var xrefOffset = Number(startxrefMatch[1]);
    if (!Number.isSafeInteger(xrefOffset) || xrefOffset <= 0 || xrefOffset >= eofIdx) {
      return { ok: false, reason: "INVALID_XREF_OFFSET" };
    }

    // Scan top-level objects and xref sections up to the final %%EOF
    var pos = 0;
    var scanLimit = eofIdx;
    var objectCount = 0;
    var topObjects = Object.create(null);
    var objectsByOffset = Object.create(null);

    while (pos < scanLimit) {
      pos = skipWsAndComments(text, pos, scanLimit);
      if (pos >= scanLimit) break;

      var tokStart = pos;
      var t1 = readToken(text, pos, scanLimit);
      if (!t1.token) {
        return { ok: false, reason: "INVALID_TOP_LEVEL_SYNTAX" };
      }

      if (t1.token === "xref") {
        var trailerIdx = text.indexOf("trailer", t1.nextPos);
        if (trailerIdx === -1 || trailerIdx >= scanLimit) {
          return { ok: false, reason: "MISSING_TRAILER" };
        }
        pos = skipWsAndComments(text, trailerIdx + 7, scanLimit);
        if (text.slice(pos, pos + 2) !== "<<") {
          return { ok: false, reason: "INVALID_TRAILER_DICT" };
        }
        pos = skipDict(text, pos, scanLimit);
        if (pos === -1) {
          return { ok: false, reason: "UNCLOSED_TRAILER_DICT" };
        }
        continue;
      }

      if (t1.token === "startxref") {
        pos = skipWsAndComments(text, t1.nextPos, scanLimit);
        var offRes = readToken(text, pos, scanLimit);
        if (!/^\d+$/.test(offRes.token)) {
          return { ok: false, reason: "INVALID_STARTXREF" };
        }
        pos = offRes.nextPos;
        continue;
      }

      if (/^\d+$/.test(t1.token)) {
        var genPos = skipWsAndComments(text, t1.nextPos, scanLimit);
        var t2 = readToken(text, genPos, scanLimit);
        var objKwPos = skipWsAndComments(text, t2.nextPos, scanLimit);
        var t3 = readToken(text, objKwPos, scanLimit);
        if (/^\d+$/.test(t2.token) && t3.token === "obj") {
          objectCount += 1;
          var objNum = Number(t1.token);
          var gen = Number(t2.token);
          var scanned = scanIndirectObjectBody(text, t3.nextPos, scanLimit);
          if (!scanned) {
            return { ok: false, reason: "UNBALANCED_OBJECTS" };
          }
          var rec = {
            objNum: objNum,
            gen: gen,
            offset: tokStart,
            dictText: scanned.dictText,
            hasStream: scanned.hasStream,
            streamStart: scanned.streamStart,
            streamLength: scanned.streamLength
          };
          topObjects[objNum] = rec;
          objectsByOffset[tokStart] = rec;
          pos = scanned.nextPos;
          continue;
        }
      }

      return { ok: false, reason: "INVALID_TOP_LEVEL_SYNTAX" };
    }

    if (objectCount === 0) {
      return { ok: false, reason: "NO_OBJECTS" };
    }

    return {
      ok: true,
      bytes: bytes,
      text: text,
      eofIdx: eofIdx,
      xrefOffset: xrefOffset,
      topObjects: topObjects,
      objectsByOffset: objectsByOffset
    };
  }

  function validatePdfStructure(bytes) {
    var parsed = parsePdfBase(bytes);
    if (!parsed.ok) {
      return { ok: false, reason: parsed.reason };
    }

    var text = parsed.text;
    var eofIdx = parsed.eofIdx;
    var objectsByOffset = parsed.objectsByOffset;
    var xrefMap = Object.create(null);
    var visitedXref = Object.create(null);
    var curOffset = parsed.xrefOffset;
    var rootRef = null;
    var usesXrefStream = false;

    for (var hop = 0; hop < MAX_XREF_HOPS && curOffset !== null; hop += 1) {
      if (!Number.isSafeInteger(curOffset) || curOffset <= 0 || curOffset >= eofIdx) {
        return { ok: false, reason: "INVALID_XREF_OFFSET" };
      }
      if (visitedXref[curOffset]) {
        return { ok: false, reason: "XREF_CYCLE" };
      }
      visitedXref[curOffset] = true;

      var atTok = readToken(text, curOffset, eofIdx);
      if (atTok.token === "xref") {
        var classic = parseClassicXrefSection(text, curOffset, eofIdx, objectsByOffset, xrefMap);
        if (!classic.ok) {
          return { ok: false, reason: classic.reason };
        }
        var tr = classic.trailerEntries;
        if (!rootRef && tr.Root) {
          rootRef = parseIndirectRef(tr.Root);
        }
        if (tr.XRefStm) {
          usesXrefStream = true;
        }
        curOffset = tr.Prev ? parseIntValue(tr.Prev) : null;
      } else {
        var xrefObj = objectsByOffset[curOffset];
        if (!xrefObj || !xrefObj.hasStream) {
          return { ok: false, reason: "INVALID_XREF_TARGET" };
        }
        var xe = extractDictEntries(xrefObj.dictText);
        if (parseNameValue(xe.Type) !== "XRef") {
          return { ok: false, reason: "INVALID_XREF_TARGET" };
        }
        if (!xe.W || !xe.Size) {
          return { ok: false, reason: "INVALID_XREF_STREAM_DICT" };
        }
        usesXrefStream = true;
        if (!rootRef && xe.Root) {
          rootRef = parseIndirectRef(xe.Root);
        }
        curOffset = xe.Prev ? parseIntValue(xe.Prev) : null;
      }
    }

    if (!rootRef) {
      return { ok: false, reason: "MISSING_ROOT_REF" };
    }

    // For classic PDFs without compressed XRef/ObjStm, verify full Catalog/Pages/Kids tree synchronously
    if (!usesXrefStream) {
      var rootXref = xrefMap[rootRef.objNum];
      if (!rootXref || rootXref.type !== 1 || rootXref.gen !== rootRef.gen) {
        return { ok: false, reason: "ROOT_NOT_IN_XREF" };
      }
      var treeCheck = validatePageTree(parsed.topObjects, rootRef);
      if (!treeCheck.ok) {
        return treeCheck;
      }
    }

    return { ok: true, usesXrefStream: usesXrefStream };
  }

  async function decompressFlateBounded(compressedBytes, budget) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("DECOMPRESSION_UNAVAILABLE");
    }
    var ds = new DecompressionStream("deflate");
    var writer = ds.writable.getWriter();
    var writePromise = writer.write(compressedBytes).then(function () {
      return writer.close();
    });
    // Prevent unhandled rejection if reader aborts first
    writePromise.catch(function () {});

    var reader = ds.readable.getReader();
    var chunks = [];
    var total = 0;

    try {
      while (true) {
        var step = await reader.read();
        if (step.done) break;
        if (!step.value || step.value.byteLength === 0) continue;
        total += step.value.byteLength;
        budget.total += step.value.byteLength;
        if (total > MAX_DECOMPRESSED_STREAM_BYTES || budget.total > MAX_TOTAL_DECOMPRESSED_BYTES) {
          try {
            await reader.cancel("Decompressed stream exceeds limit");
          } catch (e) {
            // ignore
          }
          throw new Error("DECOMPRESSED_LIMIT_EXCEEDED");
        }
        chunks.push(step.value);
      }
      await writePromise;
    } catch (err) {
      throw err;
    }

    var out = new Uint8Array(total);
    var offset = 0;
    for (var i = 0; i < chunks.length; i += 1) {
      out.set(chunks[i], offset);
      offset += chunks[i].byteLength;
    }
    return out;
  }

  function paethPredictor(a, b, c) {
    var p = a + b - c;
    var pa = Math.abs(p - a);
    var pb = Math.abs(p - b);
    var pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  }

  function applyPngPredictor(data, columns, predictor) {
    if (!predictor || predictor === 1) return data;
    if (predictor < 10 || predictor > 15 || !columns || columns < 1) {
      throw new Error("UNSUPPORTED_PREDICTOR");
    }
    var rowLen = columns + 1;
    if (data.length % rowLen !== 0) {
      throw new Error("CORRUPT_PREDICTOR_ROWS");
    }
    var rowCount = data.length / rowLen;
    var out = new Uint8Array(rowCount * columns);
    var prevRow = new Uint8Array(columns);

    for (var r = 0; r < rowCount; r += 1) {
      var srcBase = r * rowLen;
      var dstBase = r * columns;
      var filterType = data[srcBase];
      for (var c = 0; c < columns; c += 1) {
        var x = data[srcBase + 1 + c];
        var left = c > 0 ? out[dstBase + c - 1] : 0;
        var up = prevRow[c];
        var upLeft = c > 0 ? prevRow[c - 1] : 0;
        var val;
        if (filterType === 0) val = x;
        else if (filterType === 1) val = (x + left) & 0xff;
        else if (filterType === 2) val = (x + up) & 0xff;
        else if (filterType === 3) val = (x + ((left + up) >> 1)) & 0xff;
        else if (filterType === 4) val = (x + paethPredictor(left, up, upLeft)) & 0xff;
        else throw new Error("INVALID_PNG_FILTER");
        out[dstBase + c] = val;
      }
      prevRow = out.subarray(dstBase, dstBase + columns);
    }
    return out;
  }

  async function decodePdfStreamBytes(obj, bytes, budget) {
    if (!obj || !obj.hasStream || obj.streamStart < 0 || obj.streamLength < 0) {
      throw new Error("MISSING_STREAM");
    }
    var raw = bytes.subarray(obj.streamStart, obj.streamStart + obj.streamLength);
    var entries = extractDictEntries(obj.dictText);
    var filterVal = entries.Filter ? entries.Filter.trim() : "";

    var decoded = raw;
    if (filterVal) {
      var filterName = parseNameValue(filterVal);
      if (!filterName && filterVal[0] === "[") {
        var arrMatch = filterVal.match(/^\[\s*\/([^\s\]]+)\s*\]$/);
        filterName = arrMatch ? arrMatch[1] : null;
      }
      if (filterName !== "FlateDecode") {
        throw new Error("UNSUPPORTED_STREAM_FILTER");
      }
      decoded = await decompressFlateBounded(raw, budget);
    }

    if (entries.DecodeParms) {
      var parms = extractDictEntries(entries.DecodeParms);
      var predictor = parseIntValue(parms.Predictor) || 1;
      var columns = parseIntValue(parms.Columns) || 1;
      decoded = applyPngPredictor(decoded, columns, predictor);
    }

    return decoded;
  }

  function readUintBE(bytes, offset, width) {
    var val = 0;
    for (var i = 0; i < width; i += 1) {
      val = val * 256 + bytes[offset + i];
    }
    return val;
  }

  function parseXrefStreamEntries(streamBytes, dictEntries, objectsByOffset, xrefMap) {
    var w = parseIntArray(dictEntries.W);
    var size = parseIntValue(dictEntries.Size);
    if (!w || w.length !== 3 || size === null || size < 1) {
      return { ok: false, reason: "INVALID_XREF_STREAM_PARAMS" };
    }
    var entryWidth = w[0] + w[1] + w[2];
    if (entryWidth <= 0 || w[0] > 4 || w[1] > 6 || w[2] > 4) {
      return { ok: false, reason: "INVALID_XREF_STREAM_W" };
    }

    var indexArr = dictEntries.Index ? parseIntArray(dictEntries.Index) : [0, size];
    if (!indexArr || indexArr.length === 0 || indexArr.length % 2 !== 0) {
      return { ok: false, reason: "INVALID_XREF_STREAM_INDEX" };
    }

    var totalExpected = 0;
    for (var i = 0; i < indexArr.length; i += 2) {
      totalExpected += indexArr[i + 1];
    }
    if (totalExpected > MAX_XREF_ENTRIES || streamBytes.length < totalExpected * entryWidth) {
      return { ok: false, reason: "CORRUPT_XREF_STREAM_DATA" };
    }

    var pos = 0;
    for (var j = 0; j < indexArr.length; j += 2) {
      var startNum = indexArr[j];
      var count = indexArr[j + 1];
      for (var k = 0; k < count; k += 1) {
        var objNum = startNum + k;
        var type = w[0] === 0 ? 1 : readUintBE(streamBytes, pos, w[0]);
        var field2 = w[1] === 0 ? 0 : readUintBE(streamBytes, pos + w[0], w[1]);
        var field3 = w[2] === 0 ? 0 : readUintBE(streamBytes, pos + w[0] + w[1], w[2]);
        pos += entryWidth;

        if (type === 1 && objNum > 0) {
          var targetObj = objectsByOffset[field2];
          if (!targetObj || targetObj.objNum !== objNum || targetObj.gen !== field3) {
            return { ok: false, reason: "CORRUPT_XREF_TARGET" };
          }
          if (!xrefMap[objNum]) {
            xrefMap[objNum] = { type: 1, offset: field2, gen: field3 };
          }
        } else if (type === 2 && objNum > 0) {
          if (!xrefMap[objNum]) {
            xrefMap[objNum] = { type: 2, objStmNum: field2, index: field3 };
          }
        } else if (type === 0) {
          if (!xrefMap[objNum]) {
            xrefMap[objNum] = { type: 0 };
          }
        } else {
          return { ok: false, reason: "INVALID_XREF_ENTRY_TYPE" };
        }
      }
    }

    return { ok: true };
  }

  async function validatePdfDocument(bytes) {
    var syncRes = validatePdfStructure(bytes);
    if (!syncRes.ok) {
      return { ok: false, reason: syncRes.reason };
    }
    if (!syncRes.usesXrefStream) {
      return { ok: true };
    }

    var parsed = parsePdfBase(bytes);
    if (!parsed.ok) {
      return { ok: false, reason: parsed.reason };
    }

    var text = parsed.text;
    var eofIdx = parsed.eofIdx;
    var topObjects = parsed.topObjects;
    var objectsByOffset = parsed.objectsByOffset;
    var xrefMap = Object.create(null);
    var visitedXref = Object.create(null);
    var curOffset = parsed.xrefOffset;
    var rootRef = null;
    var budget = { total: 0 };

    for (var hop = 0; hop < MAX_XREF_HOPS && curOffset !== null; hop += 1) {
      if (!Number.isSafeInteger(curOffset) || curOffset <= 0 || curOffset >= eofIdx) {
        return { ok: false, reason: "INVALID_XREF_OFFSET" };
      }
      if (visitedXref[curOffset]) {
        return { ok: false, reason: "XREF_CYCLE" };
      }
      visitedXref[curOffset] = true;

      var atTok = readToken(text, curOffset, eofIdx);
      if (atTok.token === "xref") {
        var classic = parseClassicXrefSection(text, curOffset, eofIdx, objectsByOffset, xrefMap);
        if (!classic.ok) {
          return { ok: false, reason: classic.reason };
        }
        var tr = classic.trailerEntries;
        if (!rootRef && tr.Root) {
          rootRef = parseIndirectRef(tr.Root);
        }
        if (tr.XRefStm) {
          var stmOff = parseIntValue(tr.XRefStm);
          var stmObj = stmOff !== null ? objectsByOffset[stmOff] : null;
          if (!stmObj) return { ok: false, reason: "INVALID_XREFSTM" };
          var stmEntries = extractDictEntries(stmObj.dictText);
          try {
            var stmDecoded = await decodePdfStreamBytes(stmObj, bytes, budget);
            var stmParsed = parseXrefStreamEntries(stmDecoded, stmEntries, objectsByOffset, xrefMap);
            if (!stmParsed.ok) return stmParsed;
          } catch {
            return { ok: false, reason: "CORRUPT_XREF_STREAM" };
          }
        }
        curOffset = tr.Prev ? parseIntValue(tr.Prev) : null;
      } else {
        var xrefObj = objectsByOffset[curOffset];
        if (!xrefObj || !xrefObj.hasStream) {
          return { ok: false, reason: "INVALID_XREF_TARGET" };
        }
        var xe = extractDictEntries(xrefObj.dictText);
        if (parseNameValue(xe.Type) !== "XRef") {
          return { ok: false, reason: "INVALID_XREF_TARGET" };
        }
        if (!rootRef && xe.Root) {
          rootRef = parseIndirectRef(xe.Root);
        }
        try {
          var decoded = await decodePdfStreamBytes(xrefObj, bytes, budget);
          var parsedXref = parseXrefStreamEntries(decoded, xe, objectsByOffset, xrefMap);
          if (!parsedXref.ok) return parsedXref;
        } catch {
          return { ok: false, reason: "CORRUPT_XREF_STREAM" };
        }
        curOffset = xe.Prev ? parseIntValue(xe.Prev) : null;
      }
    }

    if (!rootRef) {
      return { ok: false, reason: "MISSING_ROOT_REF" };
    }

    // Resolve any compressed objects referenced in xrefMap (ObjStm)
    var resolvedObjects = Object.create(null);
    var topKeys = Object.keys(topObjects);
    for (var t = 0; t < topKeys.length; t += 1) {
      resolvedObjects[topKeys[t]] = topObjects[topKeys[t]];
    }

    var objStmNums = Object.create(null);
    var xrefKeys = Object.keys(xrefMap);
    for (var x = 0; x < xrefKeys.length; x += 1) {
      var entry = xrefMap[xrefKeys[x]];
      if (entry && entry.type === 2) {
        objStmNums[entry.objStmNum] = true;
      }
    }

    var objStmList = Object.keys(objStmNums);
    if (objStmList.length > MAX_OBJSTM_COUNT) {
      return { ok: false, reason: "TOO_MANY_OBJSTM" };
    }

    for (var s = 0; s < objStmList.length; s += 1) {
      var stmId = Number(objStmList[s]);
      var stmRec = topObjects[stmId];
      if (!stmRec || !stmRec.hasStream) {
        return { ok: false, reason: "MISSING_OBJSTM" };
      }
      var sEntries = extractDictEntries(stmRec.dictText);
      var nCount = parseIntValue(sEntries.N);
      var firstOff = parseIntValue(sEntries.First);
      if (parseNameValue(sEntries.Type) !== "ObjStm" || nCount === null || nCount < 1 || firstOff === null || firstOff < 1) {
        return { ok: false, reason: "INVALID_OBJSTM_DICT" };
      }
      var stmBytes;
      try {
        stmBytes = await decodePdfStreamBytes(stmRec, bytes, budget);
      } catch {
        return { ok: false, reason: "CORRUPT_OBJSTM_STREAM" };
      }
      if (firstOff > stmBytes.length) {
        return { ok: false, reason: "INVALID_OBJSTM_FIRST" };
      }
      var stmText = new TextDecoder("latin1").decode(stmBytes);
      var headerTokens = stmText.slice(0, firstOff).trim().split(/\s+/);
      if (headerTokens.length < nCount * 2) {
        return { ok: false, reason: "CORRUPT_OBJSTM_HEADER" };
      }
      var pairs = [];
      for (var p = 0; p < nCount; p += 1) {
        var oNumStr = headerTokens[p * 2];
        var relStr = headerTokens[p * 2 + 1];
        if (!/^\d+$/.test(oNumStr) || !/^\d+$/.test(relStr)) {
          return { ok: false, reason: "CORRUPT_OBJSTM_HEADER" };
        }
        pairs.push({ objNum: Number(oNumStr), absOffset: firstOff + Number(relStr) });
      }
      for (var k = 0; k < pairs.length; k += 1) {
        var curPair = pairs[k];
        var nextOffset = k + 1 < pairs.length ? pairs[k + 1].absOffset : stmText.length;
        if (curPair.absOffset > nextOffset || nextOffset > stmText.length) {
          return { ok: false, reason: "CORRUPT_OBJSTM_OFFSETS" };
        }
        var slice = stmText.slice(curPair.absOffset, nextOffset).trim();
        if (!resolvedObjects[curPair.objNum]) {
          resolvedObjects[curPair.objNum] = {
            objNum: curPair.objNum,
            gen: 0,
            dictText: slice
          };
        }
      }
    }

    var rootEntry = xrefMap[rootRef.objNum];
    if (!rootEntry || (rootEntry.type !== 1 && rootEntry.type !== 2)) {
      return { ok: false, reason: "ROOT_NOT_IN_XREF" };
    }

    return validatePageTree(resolvedObjects, rootRef);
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
