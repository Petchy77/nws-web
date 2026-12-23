/* New World Solutions — shared site behavior */
(function () {
  "use strict";

  var root = document.documentElement;

  /* ---- Clickjacking guard: GitHub Pages cannot send frame-ancestors, so refuse to
     render inside another site's frame and try to break out to the top window. ---- */
  if (window.top !== window.self) {
    root.classList.add("nws-framed");
    try {
      window.top.location.replace(window.location.href);
    } catch (e) { /* cross-origin top navigation blocked: page stays hidden */ }
    return;
  }

  /* ---- Language toggle (TH / EN) ---- */
  function setLang(lang) {
    root.classList.remove("lang-th", "lang-en");
    root.classList.add("lang-" + lang);
    root.setAttribute("lang", lang);

    document.querySelectorAll(".lang-toggle button").forEach(function (btn) {
      var on = btn.getAttribute("data-lang") === lang;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });

    try {
      localStorage.setItem("nws-lang", lang);
    } catch (e) { /* storage unavailable */ }
  }

  var saved = null;
  try { saved = localStorage.getItem("nws-lang"); } catch (e) { saved = null; }
  if (saved === "en" || saved === "th") { setLang(saved); }

  document.querySelectorAll(".lang-toggle button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      setLang(btn.getAttribute("data-lang"));
    });
  });

  /* ---- Mobile menu ---- */
  var menuBtn = document.getElementById("menu-toggle");
  var nav = document.getElementById("site-nav");

  if (menuBtn && nav) {
    var closeMenu = function (returnFocus) {
      if (!nav.classList.contains("open")) return;
      nav.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
      if (returnFocus) { menuBtn.focus(); }
    };

    menuBtn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });

    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        closeMenu(false);
      });
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeMenu(true);
      }
    });

    window.addEventListener("resize", function () {
      if (!window.matchMedia("(max-width: 1024px)").matches) {
        closeMenu(false);
      }
    });
  }

  /* ---- Respect reduced motion: don't autoplay demo videos ---- */
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.querySelectorAll("video[autoplay]").forEach(function (video) {
      video.removeAttribute("autoplay");
      video.pause();
    });
  }

  /* ---- Footer year ---- */
  var yearEl = document.getElementById("year");
  if (yearEl) { yearEl.textContent = String(new Date().getFullYear()); }

  /* ---- Consultation form (mailto) ---- */
  var form = document.getElementById("consultation-form");
  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();

      /* The form uses novalidate so the browser doesn't block the mailto hand-off,
         but required fields and the email format still have to be filled in. */
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      var value = function (selector) {
        var el = form.querySelector(selector);
        return (el && el.value ? el.value : "").trim() || "-";
      };

      var body = [
        "New World Solutions — consultation request",
        "",
        "Name: " + value("#contact-name"),
        "Company: " + value("#company-name"),
        "Email: " + value("#contact-email"),
        "Phone: " + value("#contact-phone"),
        "Area of interest: " + value("#contact-interest"),
        "",
        "Message:",
        value("#contact-message")
      ].join("\n");

      var subject = "Consultation request — nwsthai.com";
      window.location.href = "mailto:support@nwsthai.com?subject=" +
        encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    });
  }
})();
