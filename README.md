# New World Solutions website

Static corporate website for **New World Solutions Co., Ltd.**

## Pages and languages

Each page has an English URL and a Thai URL, so search engines index both languages:

| Page | English | Thai |
|---|---|---|
| Home | `/` | `/th/` |
| About | `/about/` | `/th/about/` |
| … | `/<page>/` | `/th/<page>/` |

**Edit the sources in `src/`, not the generated pages.** A source keeps both languages side by side (`<span class="th">…</span><span class="en">…</span>`, or any element with class `th` or `en`), and head tags carry the Thai title and description in a `data-th` attribute. Then run:

```sh
node scripts/sync-header.mjs   # only after changing the header in src/index.html
node scripts/build-pages.mjs   # writes the English pages, the Thai pages under th/, and sitemap.xml
node scripts/build-pages.mjs --check   # fails if a generated page is out of date
```

The build keeps only one language's text on each page, sets `lang`, the title, description, canonical URL and `hreflang` links, keeps internal links in the same language, and turns the TH / EN switch into links between the two versions of the page. English stays at the root and is the `x-default`.

## Local preview

Run (pages use root-relative links, so opening the file directly doesn't work well):

```sh
python3 -m http.server 4173
```

Then visit <http://localhost:4173>.

## Deployment

The site is ready for GitHub Pages. The `CNAME` file requests `nwsthai.com` as the custom domain.

1. Create/push the repository to GitHub.
2. In **Settings → Pages**, set **Deploy from a branch**, choose `main` and `/(root)`.
3. In the DNS manager authoritative for `nwsthai.com`, point the apex domain to GitHub Pages using GitHub's current documented A/AAAA records, and set `www` as a CNAME to `Petchy77.github.io`.
4. Add `www.nwsthai.com` in GitHub Pages as a redirect domain if desired, then enable HTTPS once DNS verification completes.

Microsoft 365's Domains page is not necessarily the authoritative DNS host. Verify the nameservers before changing any DNS records, and retain existing Microsoft 365 MX/TXT records.

## EMMY assistant

A chat widget (`emmy.js`, styles at the end of `styles.css`) loaded on every page. It works in three layers:

1. **FAQ (always on, free).** Answers from the `FAQ` list at the top of `emmy.js` (TH/EN keywords + answers). Edit that list when services or contact details change.
2. **AI fallback (optional).** Questions the FAQ can't match go to the `nws-emmy` Cloudflare Worker in `worker-emmy/`, which calls OpenRouter with the company information in its system prompt. Off until `EMMY_ENDPOINT` in `emmy.js` is set; without it, unmatched questions get a polite "contact our team" reply.
3. **Handoff to email.** "Contact our team" opens a short form in the chat (name, email/phone, company, message) and opens the visitor's email app with a message to support@nwsthai.com, including the chat transcript.

Enable the AI fallback:

```sh
cd worker-emmy
npx wrangler login
npx wrangler secret put OPENROUTER_API_KEY   # key from openrouter.ai/keys
npx wrangler deploy                          # prints https://nws-emmy.<subdomain>.workers.dev
curl https://nws-emmy.<subdomain>.workers.dev/health
```

Then set `EMMY_ENDPOINT = "https://nws-emmy.<subdomain>.workers.dev/api/chat"` in `emmy.js` and push.
Also add that Worker's origin to `connect-src` in the `Content-Security-Policy` meta tag of every page source in `src/` (then rebuild), or the browser will block the request.

- Model: `EMMY_MODEL` in `worker-emmy/wrangler.toml`. Defaults to a free (`:free`) OpenRouter model; free models have daily request limits, so check current free models at openrouter.ai/models.
- Allowed origins, message limits, and the company knowledge live at the top of `worker-emmy/index.js`.
- Per-IP rate limit: 20 messages/minute.
- Local test of the AI layer: `http://localhost:4173/?emmy=<worker-url>/api/chat` (override works on localhost only).

## Careers applications

`/careers/` shows open jobs from `careers/jobs.json` and an application form: position (or "general application" when nothing is open), first name, last name, date of birth (age 18–80), highest education, field of study, email, mobile, resume (PDF, DOCX or DOC, max 10 MB; Word files with macros, embedded objects, remote templates or DDE fields are refused) and a Cloudflare Turnstile check. Validation rules are shared by the page and the API in `careers/careers-rules.js`.

The form posts to the `nws-careers` Cloudflare Worker (`worker-careers/`). The Turnstile token travels in the `X-Turnstile-Token` header so the Worker verifies it (and rate-limits, 5 per minute per IP) before reading the upload. It then validates the fields and the resume content, and emails the application with the resume attached to **candidate@nwsthai.com** through Microsoft Graph. Reply in Outlook goes straight to the applicant. Nothing is stored.

The form stays closed until both `nws-careers-api` and `nws-turnstile-sitekey` metas in `src/careers/index.html` are filled in (then rebuild).

### One-time setup

1. **Turnstile** (Cloudflare dashboard → Turnstile → Add widget): hostnames `nwsthai.com`, `www.nwsthai.com`; mode Managed. Keep the site key and secret key.
2. **Entra app** (entra.microsoft.com → App registrations → New registration): name `NWS Careers Mailer`, single tenant. Note the Application (client) ID and Directory (tenant) ID. Under Certificates & secrets, add a client secret. **Do not** add Graph `Mail.Send` under API permissions: that would let the app send as every mailbox.
3. **Limit the app to the candidate mailbox** (Exchange Online PowerShell, RBAC for Applications). `<OBJECT_ID>` is the Object ID on Entra → Enterprise applications → NWS Careers Mailer:

   ```powershell
   Connect-ExchangeOnline
   New-ServicePrincipal -AppId <CLIENT_ID> -ObjectId <OBJECT_ID> -DisplayName "NWS Careers Mailer"
   New-ManagementScope -Name "NWS Careers Mailbox" -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'candidate@nwsthai.com'"
   New-ManagementRoleAssignment -App <CLIENT_ID> -Role "Application Mail.Send" -CustomResourceScope "NWS Careers Mailbox"
   # Resumes over 3 MB are sent via draft + upload session, which also needs:
   New-ManagementRoleAssignment -App <CLIENT_ID> -Role "Application Mail.ReadWrite" -CustomResourceScope "NWS Careers Mailbox"
   Test-ServicePrincipalAuthorization -Identity <CLIENT_ID> -Resource candidate@nwsthai.com   # InScope = True for both roles
   ```

4. **Deploy the Worker**: put the tenant and client IDs in `worker-careers/wrangler.toml`, then:

   ```sh
   cd worker-careers
   npx wrangler login
   npx wrangler secret put TURNSTILE_SECRET
   npx wrangler secret put GRAPH_CLIENT_SECRET
   npx wrangler deploy        # prints https://nws-careers.<subdomain>.workers.dev
   ```

5. **Open the form**: in `src/careers/index.html` set `nws-careers-api` to `https://nws-careers.<subdomain>.workers.dev/api/apply` and `nws-turnstile-sitekey` to the Turnstile site key, run `node scripts/build-pages.mjs`, then push.

Local test: `http://localhost:4173/careers/?careersApi=<worker-url>/api/apply&sitekey=1x00000000000000000000AA` (Turnstile's always-pass test key; overrides work on localhost only). The Worker accepts the `http://localhost:4173` origin only when run with `ALLOW_LOCALHOST=true` (e.g. `npx wrangler dev --var ALLOW_LOCALHOST:true`); never set it in production.

The Worker build uses the wrangler version pinned in `worker-careers/package-lock.json` (Cloudflare Builds installs it before `npx wrangler deploy`). Update it with `npm install --save-exact wrangler@<version>` in `worker-careers/`.

Security events (rejections by Turnstile, origin, size, rate limit or file checks, and each sent application) are logged as JSON in Workers Logs with the reference ID and a hashed IP only. The client secret expires (default 6 months in Entra), so renew it and run `wrangler secret put GRAPH_CLIENT_SECRET` again before then.

## Security headers

GitHub Pages can't send custom HTTP headers, so every page carries a `Content-Security-Policy` meta tag (scripts only from this site and Turnstile, styles and fonts from this site and Google Fonts, network calls only to this site and the `nws-careers` Worker) and a referrer policy. Inline `style=""` attributes and inline scripts are not allowed: put styles in `styles.css`. `frame-ancestors` doesn't work in a meta tag, so `script.js` hides the page and breaks out when it is loaded inside another site's frame. When adding a new external script, font, image host or API, update the CSP in every page source and rebuild.

## SEO and discovery

The site includes a canonical URL, crawl directives, social metadata, organization structured data, `robots.txt`, `sitemap.xml`, and `llms.txt` (a concise plain-language company summary for AI tools that choose to read it).

After a deployment is live at `https://nwsthai.com/`, the site owner should:

1. Add and verify the domain property in [Google Search Console](https://search.google.com/search-console/).
2. Submit `https://nwsthai.com/sitemap.xml` through the Sitemaps report.
3. Use URL Inspection to request indexing for the homepage and review indexing status periodically.

These are discovery and monitoring steps, not a guarantee of a particular ranking or display time. Keep titles and page copy accurate, helpful, and updated as company services change.

## Company data reference

Company registration, business categories, address, and registered capital are based on the public record at [Data for Thai](https://www.dataforthai.com/company/0135569018076/), accessed 16 September 2026.

## Stack

The site is hand-written static HTML with a single shared stylesheet (`styles.css`) and a small vanilla-JS behavior file (`script.js`) for the mobile menu, footer year, and the contact form. The only build step is `scripts/build-pages.mjs`, a dependency-free Node script whose output is committed; there is no CSS framework, or runtime CDN dependency beyond Google Fonts.

## Images and media

Pages serve WebP through `<picture>` with the original JPG or PNG as the fallback. Large photos and screenshots have two widths (`name.webp` at 1600px and `name-800.webp`) chosen with `srcset`/`sizes`. When you replace one of these images, export new WebP files at both widths with the same names. Example with ImageMagick:

```sh
convert assets/hero-server-room.jpg -quality 78 assets/hero-server-room.webp
convert assets/hero-server-room.jpg -resize 800x -quality 78 assets/hero-server-room-800.webp
```

- The header uses `assets/logo-header.png` / `.webp`, sized for its 48px slot; `assets/logo.png` stays the full-size logo for structured data.
- `assets/og-image.jpg` (1200×630) is the social preview image for every page.
- The AI demo on `/solutions/` is `assets/ai-ml-demo.mp4` (about 70 KB, converted from a 630 KB GIF) with controls, so visitors can pause it. It doesn't autoplay for visitors who ask for reduced motion.
- Images below the first screen use `loading="lazy"`. Screenshots with Thai and English versions sit in the source as a pair, and each language's page keeps only its own.

## Image credits

Photography and imagery are sourced from Wikimedia Commons and Ora One's official site under free licenses:

- `assets/hero-server-room.jpg` — "BalticServers data center" by BalticServers.com, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- `assets/about-data-center.jpg` — "Virginia Tech - data center" by Christopher Bowns, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/).
- `assets/ora-one-screen.png` — Ora One working-screen screenshot provided by New World Solutions.
- `assets/ai-ml-demo.mp4` — product demo screen recording provided by New World Solutions.
- `assets/favicon.png` — derived from the company logo.

The CC-licensed images require attribution and share-alike. For a fully public launch, consider replacing them with the company's own photography or explicitly licensed stock imagery.
