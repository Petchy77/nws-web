/* New World Solutions — Careers page logic */
(function () {
  "use strict";

  var rules = window.NWSCareersRules;
  if (!rules) return;

  var REQUEST_TIMEOUT_MS = 20000;
  var MESSAGES = {
    APPLICATION_ACCEPTED: {
      th: "ได้รับใบสมัครของคุณเพื่อดำเนินการแล้ว",
      en: "Your application has been received for processing."
    },
    JOB_UNAVAILABLE: {
      th: "ตำแหน่งที่เลือกปิดรับสมัครแล้วหรือไม่ถูกต้อง กรุณาเลือกตำแหน่งที่เปิดรับอยู่",
      en: "The selected position is closed or no longer valid. Please choose an open position."
    },
    FULL_NAME_REQUIRED: {
      th: "กรุณากรอกชื่อ-นามสกุล",
      en: "Please enter your full name."
    },
    FULL_NAME_INVALID: {
      th: "ชื่อ-นามสกุลมีความยาวหรือรูปแบบไม่ถูกต้อง",
      en: "Full name exceeds allowed length or contains invalid characters."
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
      th: "รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง",
      en: "Please enter a valid phone number."
    },
    RESUME_REQUIRED: {
      th: "กรุณาแนบไฟล์เรซูเม่ PDF",
      en: "Please attach your PDF resume."
    },
    RESUME_EMPTY: {
      th: "ไฟล์ที่แนบว่างเปล่า กรุณาเลือกไฟล์ PDF ที่สมบูรณ์",
      en: "The attached file is empty. Please choose a valid PDF file."
    },
    RESUME_TOO_LARGE: {
      th: "ไฟล์เรซูเม่มีขนาดเกิน 2 MiB กรุณาลดขนาดไฟล์แล้วลองใหม่",
      en: "The resume file exceeds 2 MiB. Please compress it and try again."
    },
    RESUME_INVALID_TYPE: {
      th: "รองรับเฉพาะไฟล์ PDF (.pdf) ที่เปิดอ่านได้ถูกต้องเท่านั้น",
      en: "Only valid, readable PDF (.pdf) files are supported."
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
  var applySectionEl = document.getElementById("apply-section");

  var formEl = document.getElementById("career-application-form");
  var jobSelectEl = document.getElementById("career-job");
  var selectedTitleEl = document.getElementById("selected-job-title");
  var selectedIdEl = document.getElementById("selected-job-id");
  var fullNameEl = document.getElementById("career-full-name");
  var emailEl = document.getElementById("career-email");
  var phoneEl = document.getElementById("career-phone");
  var resumeEl = document.getElementById("career-resume");
  var fileInfoEl = document.getElementById("career-file-info");
  var submitBtnEl = document.getElementById("career-submit");
  var feedbackEl = document.getElementById("career-feedback");

  if (!jobsGridEl || !formEl) return;

  var openJobs = [];
  var isSubmitting = false;

  function currentLang() {
    return document.documentElement.classList.contains("lang-th") ? "th" : "en";
  }

  function resolveApiUrl() {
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
    applySectionEl.hidden = state !== "ready";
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
    if (selected) {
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
    Array.prototype.forEach.call(jobSelectEl.options, function (opt) {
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
        fullNameEl.focus({ preventScroll: true });
      }, 250);
    }
  }

  function renderJobs(jobs) {
    jobsGridEl.textContent = "";
    jobSelectEl.textContent = "";

    jobs.forEach(function (job) {
      var card = document.createElement("article");
      card.className = "job-card";
      card.setAttribute("data-job-id", job.id);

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

      card.appendChild(meta);

      var h3 = document.createElement("h3");
      h3.appendChild(bilingualSpan(job.title.th, job.title.en));
      card.appendChild(h3);

      var summary = document.createElement("p");
      summary.className = "job-summary";
      summary.appendChild(bilingualSpan(job.summary.th, job.summary.en));
      card.appendChild(summary);

      var reqTh = job.requirements && Array.isArray(job.requirements.th) ? job.requirements.th : [];
      var reqEn = job.requirements && Array.isArray(job.requirements.en) ? job.requirements.en : [];
      var reqCount = Math.max(reqTh.length, reqEn.length);
      if (reqCount > 0) {
        var ul = document.createElement("ul");
        ul.className = "job-reqs";
        for (var i = 0; i < reqCount; i += 1) {
          var li = document.createElement("li");
          li.appendChild(bilingualSpan(reqTh[i] || reqEn[i], reqEn[i] || reqTh[i]));
          ul.appendChild(li);
        }
        card.appendChild(ul);
      }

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
        selectJob(job.id, true);
      });
      actions.appendChild(btn);
      card.appendChild(actions);

      jobsGridEl.appendChild(card);

      var opt = document.createElement("option");
      opt.value = job.id;
      opt.setAttribute("data-th", job.title.th + " (" + job.id + ")");
      opt.setAttribute("data-en", job.title.en + " (" + job.id + ")");
      jobSelectEl.appendChild(opt);
    });

    syncSelectOptionLabels();
    if (jobs.length > 0) {
      selectJob(jobs[0].id, false);
    }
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
        var allowSample = isSampleAllowed();

        if (!apiUrl || (data.isSampleData === true && !allowSample)) {
          sampleNoticeEl.hidden = true;
          openJobs = [];
          setSectionState("not-live");
          return;
        }

        sampleNoticeEl.hidden = !data.isSampleData;
        openJobs = rules.getOpenJobs(data, Date.now(), { allowSampleData: allowSample });
        if (openJobs.length === 0) {
          setSectionState("empty");
          return;
        }
        renderJobs(openJobs);
        setSectionState("ready");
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

    var check = rules.validatePdfMetadata({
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

  document.querySelectorAll(".lang-toggle button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      syncSelectOptionLabels();
    });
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
      fullName: fullNameEl.value,
      email: emailEl.value,
      phone: phoneEl.value
    });

    if (!fieldCheck.ok) {
      showFeedback("is-error", fieldCheck.messageCode);
      var targetEl =
        fieldCheck.field === "fullName" ? fullNameEl :
        fieldCheck.field === "email" ? emailEl :
        fieldCheck.field === "phone" ? phoneEl : jobSelectEl;
      targetEl.focus();
      return;
    }

    var fileCheck = rules.validatePdfMetadata(
      selectedFile
        ? { name: selectedFile.name, type: selectedFile.type, size: selectedFile.size }
        : null
    );
    if (!fileCheck.ok) {
      showFeedback("is-error", fileCheck.messageCode);
      resumeEl.focus();
      return;
    }

    var formData = new FormData();
    formData.append("jobId", fieldCheck.data.jobId);
    formData.append("fullName", fieldCheck.data.fullName);
    formData.append("email", fieldCheck.data.email);
    if (fieldCheck.data.phone) {
      formData.append("phone", fieldCheck.data.phone);
    }
    formData.append("resume", selectedFile, selectedFile.name);

    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timeoutId = controller
      ? setTimeout(function () {
          controller.abort();
        }, REQUEST_TIMEOUT_MS)
      : null;

    setSubmittingState(true);

    fetch(apiUrl, {
      method: "POST",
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
        if (result.status === 202 && result.body && result.body.ok) {
          showFeedback("is-success", "APPLICATION_ACCEPTED", {
            referenceId: result.body.referenceId,
            jobTitle: result.body.jobTitle
          });
          formEl.reset();
          fileInfoEl.textContent = "";
          if (openJobs.length > 0) {
            selectJob(result.body.jobId || openJobs[0].id, false);
          }
          return;
        }

        var code = result.body && result.body.messageCode ? result.body.messageCode : "";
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
        setSubmittingState(false);
      });
  });

  loadJobs();
})();
