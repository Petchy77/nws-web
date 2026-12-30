// Builds the English pages (site root) and the Thai pages (/th/) from the
// bilingual sources in src/. Each page then has its own URL per language,
// with only that language's text, its own title/description, and hreflang
// links, so search engines can index both languages.
//
//   node scripts/build-pages.mjs          write the pages and sitemap.xml
//   node scripts/build-pages.mjs --check  fail if any output is out of date
//
// In the sources, text comes in pairs: <span class="th">…</span><span class="en">…</span>
// (any element with class "th" or "en" works). Head tags carry the Thai version in
// a data-th attribute: <title data-th="…">, <meta name="description" … data-th="…">,
// og:title, og:description and og:image:alt.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";

const SITE = "https://nwsthai.com";
const root = new URL("../", import.meta.url);
const PAGES = ["", "about/", "solutions/", "it-outsourcing/", "careers/", "contact/",
  "privacy/stickwise/", "privacy/stickwise-kids/", "privacy/bloom-baby/"];
const LANGS = {
  en: { prefix: "", other: "th", locale: "en_US", otherLocale: "th_TH" },
  th: { prefix: "th/", other: "en", locale: "th_TH", otherLocale: "en_US" },
};
// Labels that only exist in attributes, translated for the Thai pages.
const THAI_ATTRS = {
  "Main navigation": "เมนูหลัก",
  "Menu": "เมนู",
  "Breadcrumb": "เส้นทางนำทาง",
  "Footer": "ลิงก์ท้ายหน้า",
  "Company statistics": "ข้อมูลบริษัท",
  "Enterprise server room": "ห้องเซิร์ฟเวอร์องค์กร",
  "Enterprise data center": "ศูนย์ข้อมูลองค์กร",
  "AI &amp; Machine Learning — live demo": "AI &amp; Machine Learning — ตัวอย่างการทำงาน",
};
const VOID = new Set(["img", "source", "input", "br", "hr", "meta", "link", "wbr"]);

const check = process.argv.includes("--check");
let stale = 0;

function out(path, content) {
  const file = new URL(path, root);
  const current = existsSync(file) ? readFileSync(file, "utf8") : null;
  if (current === content) return;
  if (check) {
    console.error("Out of date: " + path);
    stale++;
    return;
  }
  mkdirSync(dirname(file.pathname), { recursive: true });
  writeFileSync(file, content);
  console.log("wrote " + path);
}

// Remove every element whose class list contains `cls`, with its contents.
function stripLang(html, cls) {
  const open = /<([a-z][a-z0-9]*)\b[^>]*\bclass="([^"]*)"[^>]*>/gi;
  let result = "";
  let pos = 0;
  open.lastIndex = 0;
  let m;
  while ((m = open.exec(html))) {
    if (!m[2].split(/\s+/).includes(cls)) continue;
    const tag = m[1].toLowerCase();
    let end = m.index + m[0].length;
    if (!VOID.has(tag)) {
      const scan = new RegExp("<(/?)" + tag + "\\b[^>]*>", "gi");
      scan.lastIndex = end;
      let depth = 1;
      let t;
      while (depth && (t = scan.exec(html))) depth += t[1] ? -1 : 1;
      if (depth) throw new Error("Unclosed <" + tag + "> near: " + html.slice(m.index, m.index + 80));
      end = scan.lastIndex;
    }
    result += html.slice(pos, m.index);
    pos = end;
    open.lastIndex = end;
  }
  return result + html.slice(pos);
}

function pickHead(html, lang) {
  // <title data-th="…">English</title>
  html = html.replace(/<title data-th="([^"]*)">([^<]*)<\/title>/, (_, th, en) =>
    "<title>" + (lang === "th" ? th : en) + "</title>");
  // <meta … content="English" data-th="Thai">
  html = html.replace(/(<meta [^>]*content=")([^"]*)(")( data-th="([^"]*)")/g, (_, a, en, b, __, th) =>
    a + (lang === "th" ? th : en) + b);
  if (/data-th=/.test(html.split("</head>")[0])) throw new Error("Unhandled data-th in <head>");
  return html;
}

function pageUrl(lang, page) {
  return SITE + "/" + LANGS[lang].prefix + page;
}

function build(source, page, lang) {
  const L = LANGS[lang];
  let html = stripLang(source, L.other);
  html = pickHead(html, lang);
  html = html.replace(/<html lang="[a-z]+" class="lang-[a-z]+">/, `<html lang="${lang}" class="lang-${lang}">`);
  html = html.replace("<!DOCTYPE html>\n", "<!DOCTYPE html>\n<!-- Generated from src/" + page + "index.html by scripts/build-pages.mjs. Edit the source, then run: node scripts/build-pages.mjs -->\n");

  // Canonical, og:url and hreflang alternates
  html = html.replace(/<link rel="canonical" href="[^"]*">/, () =>
    `<link rel="canonical" href="${pageUrl(lang, page)}">\n` +
    `  <link rel="alternate" hreflang="en" href="${pageUrl("en", page)}">\n` +
    `  <link rel="alternate" hreflang="th" href="${pageUrl("th", page)}">\n` +
    `  <link rel="alternate" hreflang="x-default" href="${pageUrl("en", page)}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${pageUrl(lang, page)}">`);
  html = html.replace(/<meta property="og:locale" content="[^"]*">/, `<meta property="og:locale" content="${L.locale}">`);
  html = html.replace(/<meta property="og:locale:alternate" content="[^"]*">/, `<meta property="og:locale:alternate" content="${L.otherLocale}">`);
  if (!/property="og:description"/.test(html)) {
    const desc = html.match(/<meta name="description" content="([^"]*)">/);
    if (desc) html = html.replace(/(  <meta property="og:type")/, `  <meta property="og:description" content="${desc[1]}">\n$1`);
  }

  // Internal page links stay in the same language
  if (L.prefix) {
    html = html.replace(/href="\/((?:about|solutions|it-outsourcing|careers|contact|privacy\/[a-z-]+)\/)?([?#][^"]*)?"/g,
      (_, slug = "", rest = "") => `href="/${L.prefix}${slug}${rest}"`);
  }

  // Language switch: links to this page in each language
  const toggle =
    `<nav class="lang-toggle" aria-label="${lang === "th" ? "ภาษา" : "Language"}">\n` +
    ["th", "en"].map((l) => {
      const current = l === lang ? ' class="active" aria-current="true"' : "";
      const name = l === "th" ? '<span class="sr-only" lang="th"> ภาษาไทย</span>' : '<span class="sr-only" lang="en"> English</span>';
      return `          <a href="/${LANGS[l].prefix}${page}" hreflang="${l}"${current}>${l.toUpperCase()}${name}</a>\n`;
    }).join("") +
    "        </nav>";
  const toggleRe = /<div class="lang-toggle"[^>]*>[\s\S]*?<\/div>/;
  if (!toggleRe.test(html)) throw new Error("No language toggle in src/" + page + "index.html");
  html = html.replace(toggleRe, toggle);

  if (lang === "th") {
    html = html.replace(/(aria-label|alt)="([^"]*)"/g, (all, attr, value) =>
      THAI_ATTRS[value] ? `${attr}="${THAI_ATTRS[value]}"` : all);
  }
  return html;
}


const sitemap = [];
for (const page of PAGES) {
  const srcPath = "src/" + page + "index.html";
  const source = readFileSync(new URL(srcPath, root), "utf8");
  for (const lang of Object.keys(LANGS)) {
    out(LANGS[lang].prefix + page + "index.html", build(source, page, lang));
  }
  for (const lang of Object.keys(LANGS)) {
    sitemap.push(
      "  <url>\n" +
      `    <loc>${pageUrl(lang, page)}</loc>\n` +
      `    <xhtml:link rel="alternate" hreflang="en" href="${pageUrl("en", page)}"/>\n` +
      `    <xhtml:link rel="alternate" hreflang="th" href="${pageUrl("th", page)}"/>\n` +
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${pageUrl("en", page)}"/>\n` +
      "  </url>");
  }
}
out("sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
  sitemap.join("\n") + "\n</urlset>\n");

if (stale) {
  console.error(stale + " file(s) out of date. Run: node scripts/build-pages.mjs");
  process.exitCode = 1;
}
