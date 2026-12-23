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

  /* ---- Language: each language has its own pages (/ and /th/), built by
     scripts/build-pages.mjs, so the TH / EN switch is a plain link. ---- */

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
