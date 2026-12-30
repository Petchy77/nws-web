/* New World Solutions — Careers page logic */
(function () {
  "use strict";

  var rules = window.NWSCareersRules;
  if (!rules) return;

  var REQUEST_TIMEOUT_MS = 90000; // resumes up to 10 MB on slow connections
  var MESSAGES = {
    APPLICATION_ACCEPTED: {
      th: "ได้รับใบสมัครของคุณเพื่อดำเนินการแล้ว",
      en: "Your application has been received for processing."
    },
    JOB_UNAVAILABLE: {
      th: "ตำแหน่งที่เลือกปิดรับสมัครแล้วหรือไม่ถูกต้อง กรุณาเลือกตำแหน่งที่เปิดรับอยู่",
      en: "The selected position is closed or no longer valid. Please choose an open position."
    },
    FIRST_NAME_REQUIRED: {
      th: "กรุณากรอกชื่อ",
      en: "Please enter your first name."
    },
    FIRST_NAME_INVALID: {
      th: "ชื่อมีความยาวหรือรูปแบบไม่ถูกต้อง",
      en: "First name exceeds allowed length or contains invalid characters."
    },
    LAST_NAME_REQUIRED: {
      th: "กรุณากรอกนามสกุล",
      en: "Please enter your last name."
    },
    LAST_NAME_INVALID: {
      th: "นามสกุลมีความยาวหรือรูปแบบไม่ถูกต้อง",
      en: "Last name exceeds allowed length or contains invalid characters."
    },
    BIRTH_DATE_REQUIRED: {
      th: "กรุณาระบุวันเกิด",
      en: "Please enter your date of birth."
    },
    BIRTH_DATE_INVALID: {
      th: "วันเกิดไม่ถูกต้อง กรุณาตรวจสอบวัน เดือน และปีเกิด (ค.ศ.)",
      en: "Please enter a valid date of birth."
    },
    EDUCATION_REQUIRED: {
      th: "กรุณาเลือกวุฒิการศึกษาสูงสุด",
      en: "Please select your highest education level."
    },
    MAJOR_REQUIRED: {
      th: "กรุณากรอกสาขาที่จบ",
      en: "Please enter your field of study."
    },
    MAJOR_INVALID: {
      th: "สาขาที่จบมีความยาวหรือรูปแบบไม่ถูกต้อง",
      en: "Field of study exceeds allowed length or contains invalid characters."
    },
    PHONE_REQUIRED: {
      th: "กรุณากรอกเบอร์มือถือ",
      en: "Please enter your mobile number."
    },
    CAPTCHA_FAILED: {
      th: "ยืนยันตัวตนไม่สำเร็จ ข้อมูลและไฟล์ยังอยู่ กรุณากดส่งใบสมัครอีกครั้งเพื่อเริ่มการยืนยันใหม่",
      en: "Verification failed. Your details and file are still here. Select Submit Application to verify again."
    },
    EMAIL_REQUIRED: {
      th: "กรุณากรอกอีเมลติดต่อ",
      en: "Please enter your email address."
    },
    EMAIL_INVALID: {
      th: "รูปแบบอีเมลไม่ถูกต้อง",
      en: "Please enter a valid email address."
    },
    PHONE_INVALID: {
      th: "รูปแบบเบอร์มือถือไม่ถูกต้อง (9–15 หลัก)",
      en: "Please enter a valid mobile number (9–15 digits)."
    },
    RESUME_REQUIRED: {
      th: "กรุณาแนบไฟล์เรซูเม่ (PDF, DOCX หรือ DOC)",
      en: "Please attach your resume (PDF, DOCX or DOC)."
    },
    RESUME_EMPTY: {
      th: "ไฟล์ที่แนบว่างเปล่า กรุณาเลือกไฟล์ที่สมบูรณ์",
      en: "The attached file is empty. Please choose a complete file."
    },
    RESUME_TOO_LARGE: {
      th: "ไฟล์เรซูเม่มีขนาดเกิน 10 MB กรุณาลดขนาดไฟล์แล้วลองใหม่",
      en: "The resume file exceeds 10 MB. Please reduce its size and try again."
    },
    RESUME_INVALID_TYPE: {
      th: "รองรับเฉพาะไฟล์ PDF, DOCX หรือ DOC ที่เปิดอ่านได้ถูกต้องเท่านั้น",
      en: "Only valid PDF, DOCX or DOC files are supported."
    },
    RESUME_HAS_MACROS: {
      th: "ไฟล์ Word นี้มีมาโคร (macro) ระบบไม่รับเพื่อความปลอดภัย กรุณาบันทึกเป็น PDF หรือ DOCX แบบไม่มีมาโครแล้วแนบใหม่",
      en: "This Word file contains macros and can't be accepted for security reasons. Please save it as PDF or a macro-free DOCX and attach it again."
    },
    RESUME_ACTIVE_CONTENT: {
      th: "ไฟล์นี้มีส่วนที่ทำงานอัตโนมัติหรือดึงข้อมูลจากภายนอก (เช่น object ฝัง, template ภายนอก หรือ field DDE) ระบบไม่รับเพื่อความปลอดภัย กรุณาบันทึกเป็น PDF แล้วแนบใหม่",
      en: "This file contains active or external content (such as embedded objects, a remote template or DDE fields) and can't be accepted for security reasons. Please save it as PDF and attach it again."
    },
    BIRTH_DATE_TOO_YOUNG: {
      th: "ผู้สมัครต้องมีอายุอย่างน้อย 18 ปีบริบูรณ์ กรุณาตรวจสอบวันเกิด (ปี ค.ศ.)",
      en: "Applicants must be at least 18 years old. Please check your date of birth."
    },
    RATE_LIMITED: {
      th: "ส่งคำขอบ่อยเกินกำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง",
      en: "Too many submissions in a short period. Please wait a moment and try again."
    },
    RATE_LIMITER_UNAVAILABLE: {
      th: "ระบบป้องกันการส่งซ้ำขัดข้องชั่วคราวและยังไม่ได้ส่งใบสมัคร ข้อมูลของคุณยังคงอยู่ กรุณาลองใหม่อีกครั้งภายหลัง",
      en: "Rate-limiting protection is temporarily unavailable and your application was not sent. Your entries were kept; please try again later."
    },
    JOBS_CATALOG_UNAVAILABLE: {
      th: "ไม่สามารถตรวจสอบสถานะตำแหน่งงานในขณะนี้ได้และยังไม่ได้ส่งใบสมัคร กรุณาลองใหม่อีกครั้งภายหลัง",
      en: "Unable to verify job availability right now and your application was not sent. Please try again later."
    },
    ORIGIN_NOT_ALLOWED: {
      th: "ไม่อนุญาตให้ส่งคำขอจากต้นทางนี้",
      en: "Requests from this origin are not permitted."
    },
    INVALID_MULTIPART: {
      th: "รูปแบบข้อมูลฟอร์มที่ส่งไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
      en: "The submitted form payload is invalid. Please try again."
    },
    EMAIL_DELIVERY_UNAVAILABLE: {
      th: "ระบบส่งอีเมลขัดข้องชั่วคราวและยังไม่ได้ส่งใบสมัคร ข้อมูลของคุณยังคงอยู่ กรุณาลองส่งใหม่อีกครั้งภายหลัง",
      en: "Email delivery is temporarily unavailable and your application was not sent. Your entries were kept; please try again later."
    },
    EMAIL_DELIVERY_UNCERTAIN: {
      th: "ไม่สามารถยืนยันผลการส่งอีเมลไปยังฝ่ายสรรหาได้ (การเชื่อมต่อหมดเวลาหรือขาดหายระหว่างส่ง) ระบบไม่ได้ส่งซ้ำอัตโนมัติและคงข้อมูลของคุณไว้ กรุณาติดต่อ candidate@nwsthai.com เพื่อตรวจสอบก่อนส่งซ้ำ",
      en: "Unable to confirm whether the email reached our recruitment team due to a timeout or network interruption during delivery. No automatic retry was made and your entries are preserved; please check with candidate@nwsthai.com before resubmitting."
    },
    INVALID_PAYLOAD: {
      th: "ข้อมูลที่ส่งไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
      en: "The submitted data was invalid. Please try again."
    },
    PAYLOAD_TOO_LARGE: {
      th: "ขนาดคำขอเกินขีดจำกัดที่กำหนด กรุณาตรวจสอบไฟล์เรซูเม่ไม่ให้เกิน 2 MiB",
      en: "Request payload exceeds the size limit. Ensure your PDF resume is within 2 MiB."
    },
    SUBMISSION_UNCERTAIN: {
      th: "ไม่สามารถยืนยันสถานะการส่งได้ (การเชื่อมต่อหมดเวลาหรือขัดข้องระหว่างรอ) ระบบไม่ได้ส่งซ้ำอัตโนมัติและคงข้อมูลของคุณไว้",
      en: "Unable to confirm submission status due to a timeout or connection interruption. No automatic retry was made and your entries are preserved."
    }
  };

  var sampleNoticeEl = document.getElementById("sample-data-notice");
  var loadingEl = document.getElementById("jobs-loading");
  var errorEl = document.getElementById("jobs-error");
  var emptyEl = document.getElementById("jobs-empty");
  var notLiveEl = document.getElementById("jobs-not-live");
  var retryBtn = document.getElementById("jobs-retry");
  var jobsGridEl = document.getElementById("jobs-grid");
  var jobFiltersEl = document.getElementById("jobs-filters");
  var jobSearchEl = document.getElementById("jobs-search");
  var jobCategoryEl = document.getElementById("jobs-category");
  var noMatchingJobsEl = document.getElementById("jobs-no-match");

  function filterJobCards() {
    var query = jobSearchEl.value.trim().toLowerCase();
    var category = jobCategoryEl.value;
    var matched = false;
    jobsGridEl.querySelectorAll(".job-card").forEach(function (card) {
      var matches = card.dataset.searchTitle.includes(query) &&
        (!category || card.dataset.category === category);
      card.hidden = !matches;
      matched = matched || matches;
    });
    noMatchingJobsEl.hidden = jobFiltersEl.hidden || matched;
  }
  jobSearchEl.addEventListener("input", filterJobCards);
  jobCategoryEl.addEventListener("change", filterJobCards);
  var applySectionEl = document.getElementById("apply-section");

  var formEl = document.getElementById("career-application-form");
  var jobSelectEl = document.getElementById("career-job");
  var selectedTitleEl = document.getElementById("selected-job-title");
  var selectedIdEl = document.getElementById("selected-job-id");
  var firstNameEl = document.getElementById("career-first-name");
  var lastNameEl = document.getElementById("career-last-name");
  var birthDateEl = document.getElementById("career-birth-date");
  var educationEl = document.getElementById("career-education");
  var majorEl = document.getElementById("career-major");
  var captchaEl = document.getElementById("career-captcha");
  var emailEl = document.getElementById("career-email");
  var phoneEl = document.getElementById("career-phone");
  var resumeEl = document.getElementById("career-resume");
  var fileInfoEl = document.getElementById("career-file-info");
  var submitBtnEl = document.getElementById("career-submit");
  var feedbackEl = document.getElementById("career-feedback");

  if (!jobsGridEl || !formEl) return;

  var openJobs = [];
  var isSubmitting = false;
  var turnstileWidgetId = null;
  var pendingVerification = null;
  var turnstileLoading = false;
  var isLocalHost = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function localOverride(name) {
    if (!isLocalHost) return "";
    try {
      return new URLSearchParams(location.search).get(name) || "";
    } catch (e) {
      return "";
    }
  }

  function currentLang() {
    return document.documentElement.classList.contains("lang-th") ? "th" : "en";
  }

  // Thai pages live under /th/, so links stay in the visitor's language.
  var pageBase = currentLang() === "th" ? "/th" : "";

  function resolveTurnstileSiteKey() {
    if (localOverride("sitekey")) return localOverride("sitekey");
    var meta = document.querySelector('meta[name="nws-turnstile-sitekey"]');
    return meta && meta.content ? meta.content.trim() : "";
  }

  function resolveApiUrl() {
    if (localOverride("careersApi")) return localOverride("careersApi");
    if (typeof window.NWS_CAREERS_API_URL === "string" && window.NWS_CAREERS_API_URL.trim()) {
      return window.NWS_CAREERS_API_URL.trim();
    }
    var meta = document.querySelector('meta[name="nws-careers-api"]');
    if (meta && meta.content && meta.content.trim()) {
      return meta.content.trim();
    }
    return "";
  }

  function isSampleAllowed() {
    if (window.NWS_CAREERS_ALLOW_SAMPLE === true) {
      return true;
    }
    var meta = document.querySelector('meta[name="nws-careers-allow-sample"]');
    return Boolean(meta && meta.content && meta.content.trim().toLowerCase() === "true");
  }

  function bilingualSpan(thText, enText) {
    var wrapper = document.createDocumentFragment();
    var th = document.createElement("span");
    th.className = "th";
    th.textContent = thText;
    var en = document.createElement("span");
    en.className = "en";
    en.textContent = enText;
    wrapper.appendChild(th);
    wrapper.appendChild(en);
    return wrapper;
  }

  function formatDeadline(isoString) {
    if (!isoString) return null;
    var date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return null;
    try {
      var th = new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Bangkok"
      }).format(date) + " น. (GMT+7)";
      var en = new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Bangkok"
      }).format(date) + " (GMT+7)";
      return { th: th, en: en };
    } catch (e) {
      return { th: isoString, en: isoString };
    }
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KiB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MiB";
  }

  function setSectionState(state) {
    loadingEl.hidden = state !== "loading";
    errorEl.hidden = state !== "error";
    emptyEl.hidden = state !== "empty";
    if (notLiveEl) notLiveEl.hidden = state !== "not-live";
    jobsGridEl.hidden = state !== "ready";
    jobFiltersEl.hidden = state !== "ready" || jobsGridEl.classList.contains("is-job-detail");
    if (!jobFiltersEl.hidden) filterJobCards();
    applySectionEl.hidden = jobsGridEl.classList.contains("is-job-detail") ||
      (state !== "ready" && state !== "empty");
  }

  function clearFeedback() {
    feedbackEl.hidden = true;
    feedbackEl.className = "form-feedback";
    feedbackEl.textContent = "";
  }

  function showFeedback(kind, messageCode, extra) {
    var entry = MESSAGES[messageCode] || {
      th: (extra && extra.fallbackTh) || "ไม่สามารถส่งใบสมัครได้ กรุณาตรวจสอบข้อมูลแล้วลองใหม่",
      en: (extra && extra.fallbackEn) || "Unable to submit your application. Please review your details and try again."
    };

    feedbackEl.className = "form-feedback " + kind;
    feedbackEl.setAttribute("role", kind === "is-error" ? "alert" : "status");
    feedbackEl.textContent = "";

    var msgP = document.createElement("p");
    msgP.appendChild(bilingualSpan(entry.th, entry.en));
    feedbackEl.appendChild(msgP);

    if (extra && extra.jobTitle) {
      var jobP = document.createElement("p");
      jobP.style.marginTop = "6px";
      jobP.appendChild(
        bilingualSpan(
          "ตำแหน่งที่สมัคร: " + extra.jobTitle.th,
          "Position applied: " + extra.jobTitle.en
        )
      );
      feedbackEl.appendChild(jobP);
    }

    if (extra && extra.referenceId) {
      var refP = document.createElement("p");
      refP.className = "ref-id";
      refP.appendChild(
        bilingualSpan(
          "หมายเลขอ้างอิง: " + extra.referenceId,
          "Reference ID: " + extra.referenceId
        )
      );
      feedbackEl.appendChild(refP);
    }

    feedbackEl.hidden = false;
  }

  function updateSelectedJobBanner(jobId) {
    var selected = null;
    for (var i = 0; i < openJobs.length; i += 1) {
      if (openJobs[i].id === jobId) {
        selected = openJobs[i];
        break;
      }
    }

    selectedTitleEl.textContent = "";
    if (!selected && jobId === rules.GENERAL_JOB_ID) {
      selectedTitleEl.appendChild(bilingualSpan(rules.GENERAL_JOB_TITLE.th, rules.GENERAL_JOB_TITLE.en));
      selectedIdEl.textContent = "";
    } else if (selected) {
      selectedTitleEl.appendChild(bilingualSpan(selected.title.th, selected.title.en));
      selectedIdEl.textContent = "ID: " + selected.id;
    } else {
      selectedTitleEl.textContent = "-";
      selectedIdEl.textContent = "";
    }

    jobsGridEl.querySelectorAll(".job-card").forEach(function (card) {
      var isCurrent = card.getAttribute("data-job-id") === jobId;
      card.classList.toggle("is-selected", isCurrent);
    });
  }

  function syncSelectOptionLabels() {
    var lang = currentLang();
    var options = Array.prototype.slice.call(jobSelectEl.options).concat(Array.prototype.slice.call(educationEl.options));
    options.forEach(function (opt) {
      var th = opt.getAttribute("data-th");
      var en = opt.getAttribute("data-en");
      if (th && en) {
        opt.textContent = lang === "th" ? th : en;
      }
    });
  }

  function selectJob(jobId, scrollToForm) {
    if (!jobId) return;
    jobSelectEl.value = jobId;
    updateSelectedJobBanner(jobId);

    if (scrollToForm) {
      applySectionEl.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(function () {
        firstNameEl.focus({ preventScroll: true });
      }, 250);
    }
  }

  function renderJobs(jobs, company) {
    jobsGridEl.textContent = "";
    jobSelectEl.textContent = "";
    var requestedJobId = new URLSearchParams(location.search).get("job");
    var selectedJob = jobs.find(function (job) { return job.id === requestedJobId; });
    jobsGridEl.classList.toggle("is-job-detail", Boolean(selectedJob));
    jobSelectEl.disabled = Boolean(selectedJob);

    if (selectedJob) {
      var back = document.createElement("a");
      back.className = "job-back";
      back.href = pageBase + "/careers/#jobs-grid";
      back.appendChild(bilingualSpan("← ดูทุกตำแหน่ง", "← All openings"));
      jobsGridEl.appendChild(back);
    }

    jobs.forEach(function (job) {
      var opt = document.createElement("option");
      opt.value = job.id;
      opt.setAttribute("data-th", job.title.th + " (" + job.id + ")");
      opt.setAttribute("data-en", job.title.en + " (" + job.id + ")");
      jobSelectEl.appendChild(opt);
      if (selectedJob && job !== selectedJob) return;

      var card = document.createElement("article");
      card.className = "job-card";
      card.setAttribute("data-job-id", job.id);
      card.dataset.searchTitle = (job.title.th + " " + job.title.en).toLowerCase();
      card.dataset.category = job.category || "";

      var meta = document.createElement("div");
      meta.className = "job-meta";

      if (job.department && job.department.th && job.department.en) {
        var deptPill = document.createElement("span");
        deptPill.className = "job-pill";
        deptPill.appendChild(bilingualSpan(job.department.th, job.department.en));
        meta.appendChild(deptPill);
      }

      if (job.employmentType && job.employmentType.th && job.employmentType.en) {
        var typePill = document.createElement("span");
        typePill.className = "job-pill green";
        typePill.appendChild(bilingualSpan(job.employmentType.th, job.employmentType.en));
        meta.appendChild(typePill);
      }

      if (job.location && job.location.th && job.location.en) {
        var locPill = document.createElement("span");
        locPill.className = "job-pill";
        locPill.appendChild(bilingualSpan(job.location.th, job.location.en));
        meta.appendChild(locPill);
      }

      var h3 = document.createElement("h3");
      h3.appendChild(bilingualSpan(job.title.th, job.title.en));
      card.appendChild(h3);

      var unspecified = { th: "ยังไม่ระบุ", en: "To be confirmed" };
      function addFacts(container, rows) {
        var list = document.createElement("dl");
        list.className = "job-facts";
        rows.forEach(function (row) {
          var label = document.createElement("dt");
          label.appendChild(bilingualSpan(row[0], row[1]));
          var value = document.createElement("dd");
          if (row[3]) {
            var anchor = document.createElement("a");
            anchor.href = row[3];
            anchor.textContent = row[2];
            value.appendChild(anchor);
          } else {
            var localized = row[2] || unspecified;
            value.appendChild(bilingualSpan(localized.th, localized.en));
          }
          list.appendChild(label);
          list.appendChild(value);
        });
        container.appendChild(list);
      }
      if (selectedJob && company) {
        addFacts(card, [
          ["บริษัท", "Company", company.name],
          ["ที่อยู่บริษัท", "Company address", company.address],
          ["เงินเดือน", "Salary", job.salary],
          ["ระยะเวลาสัญญา", "Contract duration", job.contractDuration],
          ["อีเมลฝ่ายสรรหา", "Recruitment email", company.email, "mailto:" + company.email],
          ["เบอร์โทรบริษัท", "Company phone", company.phone, "tel:" + company.telephone]
        ]);
      }
      if (!selectedJob) {
        var summary = document.createElement("p");
        summary.className = "job-summary";
        summary.appendChild(bilingualSpan(job.summary.th, job.summary.en));
        card.appendChild(summary);
        if (meta.childElementCount) card.appendChild(meta);

        var link = document.createElement("a");
        link.className = "job-detail-link";
        link.href = pageBase + "/careers/?job=" + encodeURIComponent(job.id) + "#jobs-grid";
        link.appendChild(bilingualSpan("ดูรายละเอียดและสมัคร", "Details"));
        link.setAttribute("aria-label", currentLang() === "th"
          ? "ดูรายละเอียดและสมัคร " + job.title.th
          : "Details and application for " + job.title.en);
        card.appendChild(link);
        jobsGridEl.appendChild(card);
        return;
      }

      var details = document.createElement("div");
      var detailHeading = document.createElement("h4");
      detailHeading.appendChild(bilingualSpan("รายละเอียดตำแหน่ง", "Job details"));
      details.appendChild(detailHeading);
      addFacts(details, [
        ["จำนวนอัตรา", "Openings", job.openings ? { th: job.openings + " อัตรา", en: String(job.openings) } : null],
        ["สถานที่ทำงานจริง", "Worksite", job.worksite],
        ["วันทำงาน", "Working days", job.workdays],
        ["เวลาทำงาน", "Working hours", job.workHours]
      ]);
      function appendJobList(items, titleTh, titleEn) {
        var th = items && Array.isArray(items.th) ? items.th : [];
        var en = items && Array.isArray(items.en) ? items.en : [];
        var count = Math.max(th.length, en.length);
        if (!count) return;
        var heading = document.createElement("h4");
        heading.appendChild(bilingualSpan(titleTh, titleEn));
        details.appendChild(heading);
        var ul = document.createElement("ul");
        ul.className = "job-reqs";
        for (var i = 0; i < count; i += 1) {
          var li = document.createElement("li");
          li.appendChild(bilingualSpan(th[i] || en[i], en[i] || th[i]));
          ul.appendChild(li);
        }
        details.appendChild(ul);
      }
      appendJobList(job.duties || job.overview, "หน้าที่รับผิดชอบ", "Job Description");
      if (!job.duties && !job.overview) {
        appendJobList({ th: [job.summary.th], en: [job.summary.en] }, "หน้าที่รับผิดชอบ", "Job Description");
      }
      appendJobList(job.requirements, "คุณสมบัติ", "Qualifications");
      if (job.sections && job.sections.length) {
        var qualificationsHeading = document.createElement("h4");
        qualificationsHeading.appendChild(bilingualSpan("คุณสมบัติและทักษะเฉพาะทาง", "Qualifications & specialist skills"));
        details.appendChild(qualificationsHeading);
      }
      (job.sections || []).forEach(function (section) {
        appendJobList(section.items, section.heading.th, section.heading.en);
      });
      appendJobList(job.benefits || { th: [unspecified.th], en: [unspecified.en] }, "สวัสดิการ", "Benefits");
      if (details.childElementCount) card.appendChild(details);

      var deadline = formatDeadline(job.closesAt);
      if (deadline) {
        var deadlineEl = document.createElement("p");
        deadlineEl.className = "job-deadline";
        deadlineEl.appendChild(
          bilingualSpan("ปิดรับสมัคร: " + deadline.th, "Closes: " + deadline.en)
        );
        card.appendChild(deadlineEl);
      }

      var actions = document.createElement("div");
      actions.className = "job-card-actions";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-primary";
      btn.setAttribute("data-apply-job-id", job.id);
      btn.appendChild(bilingualSpan("สมัครตำแหน่งนี้", "Apply for this position"));
      btn.addEventListener("click", function () {
        clearFeedback();
        applySectionEl.hidden = false;
        loadTurnstile(resolveTurnstileSiteKey());
        selectJob(job.id, true);
      });
      actions.appendChild(btn);
      card.appendChild(actions);

      jobsGridEl.appendChild(card);

    });

    var generalOpt = document.createElement("option");
    generalOpt.value = rules.GENERAL_JOB_ID;
    generalOpt.setAttribute("data-th", rules.GENERAL_JOB_TITLE.th);
    generalOpt.setAttribute("data-en", rules.GENERAL_JOB_TITLE.en);
    jobSelectEl.appendChild(generalOpt);

    syncSelectOptionLabels();
    selectJob(selectedJob ? selectedJob.id : jobs.length > 0 ? jobs[0].id : rules.GENERAL_JOB_ID, false);
  }

  function renderEducationOptions() {
    educationEl.textContent = "";
    var placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.setAttribute("data-th", "เลือกวุฒิการศึกษา");
    placeholder.setAttribute("data-en", "Select education level");
    educationEl.appendChild(placeholder);
    rules.EDUCATION_LEVELS.forEach(function (level) {
      var opt = document.createElement("option");
      opt.value = level.value;
      opt.setAttribute("data-th", level.th);
      opt.setAttribute("data-en", level.en);
      educationEl.appendChild(opt);
    });
  }

  function todayInBangkok() {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  /* ---- Cloudflare Turnstile (human verification) ---- */
  function loadTurnstile(siteKey) {
    if (turnstileWidgetId !== null || !captchaEl || turnstileLoading) return;
    turnstileLoading = true;
    window.nwsCareersTurnstileReady = function () {
      turnstileLoading = false;
      if (!window.turnstile || turnstileWidgetId !== null) return;
      turnstileWidgetId = window.turnstile.render(captchaEl, {
        sitekey: siteKey,
        action: "careers-apply",
        language: currentLang(),
        execution: "execute",
        appearance: "execute",
        retry: "never",
        callback: finishVerification,
        "expired-callback": verificationFailed,
        "timeout-callback": verificationFailed,
        "error-callback": verificationFailed
      });
      if (pendingVerification) executeVerification();
    };
    if (window.turnstile) {
      window.nwsCareersTurnstileReady();
      return;
    }
    var script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=nwsCareersTurnstileReady";
    script.async = true;
    script.defer = true;
    script.onerror = function () {
      turnstileLoading = false;
      verificationFailed();
    };
    document.head.appendChild(script);
  }

  function verificationFailed() {
    finishVerification(null);
  }

  function finishVerification(token) {
    if (!pendingVerification) return;
    var pending = pendingVerification;
    pendingVerification = null;
    clearTimeout(pending.timeout);
    pending.resolve(token);
  }

  function executeVerification() {
    try {
      window.turnstile.reset(turnstileWidgetId);
      window.turnstile.execute(captchaEl);
    } catch (e) {
      verificationFailed();
    }
  }

  function retireVerification() {
    captchaEl.hidden = true;
    if (window.turnstile && turnstileWidgetId !== null) {
      try { window.turnstile.remove(turnstileWidgetId); } catch (e) {}
    }
    turnstileWidgetId = null;
  }

  function requestVerification() {
    captchaEl.hidden = false;
    return new Promise(function (resolve) {
      pendingVerification = {
        resolve: resolve,
        timeout: setTimeout(verificationFailed, 90000)
      };
      if (turnstileWidgetId !== null) executeVerification();
      else loadTurnstile(resolveTurnstileSiteKey());
    });
  }

  function loadJobs() {
    setSectionState("loading");
    fetch("/careers/jobs.json", { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        return res.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.jobs)) {
          throw new Error("Invalid jobs payload");
        }

        var apiUrl = resolveApiUrl();
        var siteKey = resolveTurnstileSiteKey();
        var allowSample = isSampleAllowed();

        if (!apiUrl || !siteKey || (data.isSampleData === true && !allowSample)) {
          sampleNoticeEl.hidden = true;
          openJobs = [];
          setSectionState("not-live");
          return;
        }

        sampleNoticeEl.hidden = !data.isSampleData;
        openJobs = rules.getOpenJobs(data, Date.now(), { allowSampleData: allowSample });
        renderJobs(openJobs, data.company);
        if (!jobsGridEl.classList.contains("is-job-detail")) loadTurnstile(siteKey);
        setSectionState(openJobs.length === 0 ? "empty" : "ready");
        if (location.hash === "#jobs-grid" && openJobs.length) jobsGridEl.scrollIntoView();
      })
      .catch(function () {
        sampleNoticeEl.hidden = true;
        setSectionState("error");
      });
  }

  function updateFileInfo() {
    var file = resumeEl.files && resumeEl.files[0] ? resumeEl.files[0] : null;
    fileInfoEl.textContent = "";
    fileInfoEl.classList.remove("is-invalid");
    if (!file) return;

    var check = rules.validateResumeMetadata({
      name: file.name,
      type: file.type,
      size: file.size
    });

    var sizeText = formatBytes(file.size);
    if (!check.ok) {
      fileInfoEl.classList.add("is-invalid");
      var errMsg = MESSAGES[check.messageCode];
      fileInfoEl.appendChild(
        bilingualSpan(
          file.name + " (" + sizeText + ") — " + errMsg.th,
          file.name + " (" + sizeText + ") — " + errMsg.en
        )
      );
      return;
    }

    fileInfoEl.appendChild(
      bilingualSpan(
        "ไฟล์ที่เลือก: " + file.name + " (" + sizeText + ")",
        "Selected file: " + file.name + " (" + sizeText + ")"
      )
    );
  }

  function setSubmittingState(submitting) {
    isSubmitting = submitting;
    submitBtnEl.disabled = submitting;
    submitBtnEl.setAttribute("aria-busy", submitting ? "true" : "false");
    var status = document.getElementById("career-submit-status");
    status.textContent = "";
    if (submitting) {
      status.appendChild(bilingualSpan("กำลังตรวจไฟล์และส่งใบสมัคร กรุณารอสักครู่", "Checking your file and sending your application. Please wait."));
    }
    submitBtnEl.textContent = "";
    if (submitting) {
      submitBtnEl.appendChild(bilingualSpan("กำลังส่งใบสมัคร...", "Submitting application..."));
    } else {
      submitBtnEl.appendChild(bilingualSpan("ส่งใบสมัคร", "Submit Application"));
    }
  }

  jobSelectEl.addEventListener("change", function () {
    updateSelectedJobBanner(jobSelectEl.value);
  });

  resumeEl.addEventListener("change", function () {
    updateFileInfo();
  });

  retryBtn.addEventListener("click", function () {
    loadJobs();
  });

  formEl.addEventListener("submit", function (event) {
    event.preventDefault();
    if (isSubmitting) return;

    clearFeedback();

    var apiUrl = resolveApiUrl();
    if (!apiUrl) {
      showFeedback("is-error", "EMAIL_DELIVERY_UNAVAILABLE");
      return;
    }

    var selectedFile = resumeEl.files && resumeEl.files[0] ? resumeEl.files[0] : null;
    var fieldCheck = rules.validateApplicantFields({
      jobId: jobSelectEl.value,
      firstName: firstNameEl.value,
      lastName: lastNameEl.value,
      birthDate: birthDateEl.value,
      education: educationEl.value,
      major: majorEl.value,
      email: emailEl.value,
      phone: phoneEl.value
    });

    if (!fieldCheck.ok) {
      showFeedback("is-error", fieldCheck.messageCode);
      var fieldEls = {
        firstName: firstNameEl,
        lastName: lastNameEl,
        birthDate: birthDateEl,
        education: educationEl,
        major: majorEl,
        email: emailEl,
        phone: phoneEl
      };
      (fieldEls[fieldCheck.field] || jobSelectEl).focus();
      return;
    }

    var fileCheck = rules.validateResumeMetadata(
      selectedFile
        ? { name: selectedFile.name, type: selectedFile.type, size: selectedFile.size }
        : null
    );
    if (!fileCheck.ok) {
      showFeedback("is-error", fileCheck.messageCode);
      resumeEl.focus();
      return;
    }

    // Check the file content before uploading (the server always checks again).
    // Older browsers without DecompressionStream skip the deep check and rely on the server.
    setSubmittingState(true);
    readFileBytes(selectedFile)
      .then(function (bytes) {
        if (typeof DecompressionStream !== "function") return { ok: true };
        return rules.validateResumeDocument(bytes, fileCheck.kind);
      })
      .then(function (contentCheck) {
        if (!contentCheck.ok) {
          setSubmittingState(false);
          showFeedback("is-error", contentCheck.messageCode);
          resumeEl.focus();
          return;
        }
        verifyAndSubmit(fieldCheck, selectedFile, apiUrl, false);
      })
      .catch(function () {
        setSubmittingState(false);
        showFeedback("is-error", "RESUME_INVALID_TYPE");
      });
  });

  function readFileBytes(file) {
    if (typeof file.arrayBuffer === "function") {
      return file.arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
    }
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(new Uint8Array(reader.result)); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsArrayBuffer(file);
    });
  }

  function verifyAndSubmit(fieldCheck, selectedFile, apiUrl, retried) {
    var status = document.getElementById("career-submit-status");
    status.textContent = "";
    status.appendChild(bilingualSpan("กำลังยืนยันตัวตน กรุณารอสักครู่", "Verifying. Please wait."));
    requestVerification().then(function (token) {
      if (!token) {
        retireVerification();
        setSubmittingState(false);
        showFeedback("is-error", "CAPTCHA_FAILED");
        return;
      }
      sendApplication(fieldCheck, selectedFile, apiUrl, token, retried);
    });
  }

  function sendApplication(fieldCheck, selectedFile, apiUrl, token, retried) {
    var formData = new FormData();
    Object.keys(fieldCheck.data).forEach(function (key) {
      formData.append(key, fieldCheck.data[key]);
    });
    formData.append("resume", selectedFile, selectedFile.name);

    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timeoutId = controller
      ? setTimeout(function () {
          controller.abort();
        }, REQUEST_TIMEOUT_MS)
      : null;

    setSubmittingState(true);

    var retryVerification = false;
    fetch(apiUrl, {
      method: "POST",
      headers: { "X-Turnstile-Token": token },
      body: formData,
      signal: controller ? controller.signal : undefined
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (body) {
            return { status: res.status, body: body };
          });
      })
      .then(function (result) {
        if (result.status === 202 && result.body && result.body.ok === true &&
            result.body.referenceId && !result.body.messageCode) {
          showFeedback("is-success", "APPLICATION_ACCEPTED", {
            referenceId: result.body.referenceId,
            jobTitle: result.body.jobTitle
          });
          var appliedJobId = jobSelectEl.value;
          formEl.reset();
          fileInfoEl.textContent = "";
          selectJob(appliedJobId, false);
          return;
        }

        var code = result.body && result.body.messageCode ? result.body.messageCode : "";
        // The Worker rejects this case before reading the application or sending email.
        if (!retried && result.status === 403 && code === "CAPTCHA_FAILED" && result.body.ok === false) {
          retryVerification = true;
          return;
        }
        if (!code) {
          if (result.status === 409) code = "JOB_UNAVAILABLE";
          else if (result.status === 413) code = "PAYLOAD_TOO_LARGE";
          else if (result.status === 415) code = "RESUME_INVALID_TYPE";
          else if (result.status === 429) code = "RATE_LIMITED";
          else if (result.status === 504) code = "EMAIL_DELIVERY_UNCERTAIN";
          else if (result.status >= 500) code = "EMAIL_DELIVERY_UNAVAILABLE";
        }
        var kind = code === "EMAIL_DELIVERY_UNCERTAIN" ? "is-uncertain" : "is-error";
        showFeedback(kind, code, { referenceId: result.body && result.body.referenceId });
      })
      .catch(function () {
        // Timeout or connection interruption: do not auto-retry and preserve all form fields
        showFeedback("is-uncertain", "SUBMISSION_UNCERTAIN");
      })
      .finally(function () {
        if (timeoutId) clearTimeout(timeoutId);
        if (retryVerification) {
          verifyAndSubmit(fieldCheck, selectedFile, apiUrl, true);
          return;
        }
        retireVerification();
        setSubmittingState(false);
      });
  }

  renderEducationOptions();
  syncSelectOptionLabels();
  // Date picker range: age 18–80
  var today = todayInBangkok();
  var thisYear = Number(today.slice(0, 4));
  birthDateEl.max = (thisYear - rules.MIN_APPLICANT_AGE) + today.slice(4);
  birthDateEl.min = (thisYear - rules.MAX_APPLICANT_AGE) + today.slice(4);
  resumeEl.setAttribute("accept", rules.RESUME_ACCEPT);
  loadJobs();
})();
