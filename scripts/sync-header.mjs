import { readFileSync, writeFileSync } from "node:fs";

// Copies the header from src/index.html to the other page sources in src/.
// Run node scripts/build-pages.mjs afterwards.
const root = new URL("../src/", import.meta.url);
const headerPattern = /  <div class="topbar">[\s\S]*?  <\/header>/;
const navPattern = /<nav\b[\s\S]*?<\/nav>/;
const active = ' class="active" aria-current="page"';
const source = readFileSync(new URL("index.html", root), "utf8");
const header = source.match(headerPattern)?.[0];
if (!header?.includes(active)) throw new Error("Home header is missing or has no active page");

const check = process.argv.includes("--check");
for (const slug of ["about", "solutions", "it-outsourcing", "careers", "contact"]) {
  const file = new URL(slug + "/index.html", root);
  const original = readFileSync(file, "utf8");
  if (!headerPattern.test(original)) throw new Error("Missing header on " + slug);
  const href = 'href="/' + slug + '/"';
  const updatedHeader = header.replace(navPattern, (nav) => {
    if (!nav.includes(href)) throw new Error("Missing navigation link for " + slug);
    return nav.replace(active, "").replace(href, href + active);
  });
  const updated = original.replace(headerPattern, () => updatedHeader);
  if (updated === original) continue;
  if (check) {
    console.error("Header differs on " + slug);
    process.exitCode = 1;
  } else {
    writeFileSync(file, updated);
  }
}
