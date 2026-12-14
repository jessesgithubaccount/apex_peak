# Change log

## Course lessons: text, pictures, videos and quizzes (Udemy style)

- **Admin → courses → Edit** now has a **Course cover image** (upload; shown on the course card and course page) and an **Open this course's lessons on the website** switch.
- Each lecture in the curriculum has an **Edit lesson** button. A lesson is built from blocks you can put in any order: **Text**, **Heading**, **Image**, **Video** and **Quiz**. An **Add here** bar sits between every two blocks, so you can insert a picture or quiz exactly where you want it. Move blocks with the arrows.
- **Text** supports `**bold**`, `*italic*`, links, bullet and numbered lists, quotes, `## headings` and code blocks. **Images** take a caption and alt text (JPG, PNG, WebP, GIF, up to 8 MB). **Videos** are either uploaded (MP4/WebM, up to 80 MB) or a YouTube or Vimeo link. **Quizzes** have a title, a pass mark, any number of questions, 2 to 8 answers each, single or "select all that apply", and an optional explanation.
- Students open lessons at `/learn/<course-id>` (the course page shows a **Start learning** button): a lesson page with a course-content sidebar, previous/next, mark as complete and a progress bar. Progress is remembered in the student's browser. Quizzes are marked on the server, so the correct answers are never sent to the page until a student has checked their answers.
- Under the hood: migration `0011_course_content.sql` (table `course_content`); new `worker/course-lessons.js`; admin API `GET/PUT /api/admin/course-content/<id>` and `PUT /api/admin/course-media?course=<id>`; public API `GET /api/course/<id>` and `POST /api/course/<id>/quiz`; uploads go to R2 under `courses/<id>/`. A lecture is now `[title, minutes, lectureId]` in the saved course (the old two-item form still works). Deleting a course removes its lessons and uploaded files when you press Save courses.
- New admin script note: there was already a receipts `checkFile`; the course editor uses `checkCourseFile`.

**To deploy:** `npx wrangler d1 migrations apply apexsolutions-db --remote`, then push to GitHub (or `npx wrangler deploy`).

## Business metrics: receipts, customer analysis and Excel export

- New **business metrics** item in the Menu. Revenue is worked out from receipts you upload by hand, so the figures are exactly what you have been paid.
- **Upload a receipt**: customer (pick from your quote requests or type anyone), service, receipt date, amount in KES, payment method (M-Pesa, bank transfer, cash, card, cheque, other), receipt number, payment reference, notes, and an optional photo or PDF (JPG, PNG, WebP, GIF or PDF, up to 8 MB; drag and drop works). Picking a customer from the list fills in their name, email, phone and service. Receipts can be edited (including replacing or removing the file) and deleted. A receipt number that is already recorded is refused, so the same receipt is not counted twice.
- **Figures** for the period you choose (all time, this or last month, last 30 or 90 days, this or last year, or custom dates): revenue, number of receipts, average receipt, paying customers, new customers and repeat customers, each compared with the previous period. Charts show revenue by month, by service and by payment method.
- **Customer analysis**: one row per customer with receipts, total paid, average, share of revenue, first and last payment, main service and One-time / Repeat. Rank by total, number of receipts, average, latest payment or name, and search by name, email, phone, service or receipt number. Orders marked Delivered with no receipt are listed with an Add receipt button, so no revenue is forgotten.
- **Export to Excel** downloads a real .xlsx of the chosen period with six sheets: Summary, Customers, Receipts, Monthly revenue, By service and By payment method. Totals are live formulas. It is built in the browser with no outside library.
- Code layout: the screen's styles, markup and script sit in clearly headed sections of `public/admin.html` (search for `BUSINESS METRICS`), and the API is one commented module in `worker/index.js` (search for `Receipts (admin screen`). The Excel writer is plain code in the same script, so no library is loaded.
- Under the hood: migration `0009_receipts.sql` (table `receipts`, money stored as whole cents); admin-only API `GET/POST /api/admin/receipts`, `PUT/DELETE /api/admin/receipts/<id>` and `GET /api/admin/receipts/<id>/file`. Receipt files sit privately in R2 under `receipts/<id>/` and are only served through that admin-only route (the public `/media` route cannot reach them). All input is validated on the server, and every change needs the Cloudflare Access sign-in plus the `X-Apex-Admin` header, like the rest of the admin API.

**To deploy:** `npx wrangler d1 migrations apply apexsolutions-db --remote`, then `npx wrangler deploy`.

## Edit the whole site from the admin dashboard

- New admin screens (Menu): **site text**, **services**, **courses**.
- **Site text**: a live preview of the website inside the admin. Switch on *Edit text*, click any heading, paragraph or button label, type, press Enter, then *Save changes*. Changes are stored as wording overrides (original text → new text), so the same wording repeated elsewhere (menu and footer) changes together. Saved changes are listed with a **Revert** button. Page titles and the home-page search description are editable too.
- **Services**: add, edit, reorder and delete the services shown on the home page and Services page, with the price, "From" flag and price note used by the Get Quote form. *Show on website* / *Offer in quote form* control where each one appears.
- **Courses**: add, edit, reorder and delete E-learning courses: title, category, level, picture, colour, summary, what students learn, requirements, who it is for, description and the full lesson plan (sections and lectures with minutes). Course totals and category tabs update automatically.
- Each screen has **Reset to original**, which removes your edits and restores the built-in content.
- Under the hood: new D1 table `site_content` (migration `0008_site_content.sql`); `GET /api/site` (public), `GET/PUT/DELETE /api/admin/site[/<key>]` (admin only, input validated and size-limited); `/site-preview` (admin hostname only); `public/site-content.js` applies the content on the public site, `public/site-editor.js` powers click-to-edit, `public/site-defaults.json` holds the original content. `legacy.html` now reads `window.__SITE` (injected by the Worker) for courses, services in the quote form, and page titles; if nothing has been saved it behaves exactly as before.
- Text edits use `textContent`/escaped HTML only, so edited content cannot inject scripts into the site.

**To deploy:** `npx wrangler d1 migrations apply apexsolutions-db --remote`, then `npx wrangler deploy`.

## Full user records in D1, private copy in R2

- `users` (D1) now holds everything the customer entered in the Get Quote form: name, email, phone, WhatsApp number and whether the phone is on WhatsApp, location, follow-up consent, and the full form answers (`data_json`). Returning customers' latest non-empty answers update the record. Migration `0006_user_profile.sql`.
- R2 keeps a private JSON copy per customer at `users/<id>/profile.json` (profile, form answers, orders with status). It is refreshed when they finish a quote and whenever you change an order's Delivery status. The password hash is never included.
- Objects under `users/` are not served by `/media` (public site returns 404), and the bucket has no public access.
- D1 is the source of truth; if the R2 write ever fails it is logged and the request still succeeds.
- Deploy: `npx wrangler d1 migrations apply apexsolutions-db --remote`, then `npx wrangler deploy`.

## Customer accounts and orders

- The Get Quote form now has a **Create a password** step (password + confirm, 8+ characters) before the quote summary.
- An account is created **only when the visitor finishes the form** (`POST /api/leads/complete`). Autosaves (`/api/leads/save`) never carry or store a password, so people who abandon the form get no account.
- If the email already has an account, the password must match it; the new request is then added as another order on that account (otherwise a 409 asks them to use their existing password).
- After sending, the success screen counts down and redirects to `/account?welcome=1` after 5 seconds (with a "Go now" link).
- New `/account` page: sign in for returning customers, and a list of their orders (the services they requested) with status **Requested / In progress / Delivered**.
- Admin dashboard: each completed lead gets a **Delivery** dropdown; setting it to Delivered stamps the delivery date shown to the customer.
- New migration `0005_accounts_orders.sql` (`users`, `user_sessions`, `orders`). Passwords are hashed with PBKDF2-SHA256 (100,000 iterations, per-user salt); sessions are random tokens stored hashed, in an HttpOnly, SameSite=Lax cookie for 30 days. Sign-in is rate limited.
- API: `POST /api/account/login`, `POST /api/account/logout`, `GET /api/account/me` (public hostname only).
- **Fix:** the `routes` in `wrangler.jsonc` used `apexsolutions.co.ke/*` with `custom_domain: true`, which Cloudflare rejects (Custom Domains cannot contain paths or wildcards). They are now plain hostnames.

**To deploy:** `npx wrangler d1 migrations apply apexsolutions-db --remote`, then `npx wrangler deploy`.

## Split admin onto its own subdomain

- The admin dashboard now lives at `admin.apexsolutions.co.ke` instead of `apexsolutions.co.ke/admin`. The public site keeps `apexsolutions.co.ke`. Same Worker, same D1/R2 data — routed by hostname in `worker/index.js`.
- `wrangler.jsonc` gains a `routes` entry for each hostname (`custom_domain: true`) and an `ADMIN_HOST` var; `npx wrangler deploy` creates both Custom Domains.
- `/api/admin/*` now 404s on the public site's hostname — it only exists on `admin.apexsolutions.co.ke`.
- Update your Cloudflare Access application to a single public-hostname rule on `admin.apexsolutions.co.ke/*` instead of the old path-based rules. See README.
- `admin.html`'s "View website" and "View case study" links now point at `https://apexsolutions.co.ke/...` explicitly, since they're cross-domain now.

## All-Cloudflare release

**Storage: Backblaze B2 → Cloudflare R2**
- `worker/index.js` now uses the `MEDIA` R2 binding for image/video upload, delete and delivery.
- `/media/*` serves from R2 with byte ranges (Safari/iOS video), `ETag`/304 and a 416 for bad ranges. Only keys shaped like `projects/<id>/<file>` are served.
- Videos upload through `PUT /api/admin/uploads/video` (streamed into R2). Presigned-URL signing and the Backblaze CORS setup are gone.
- Removed `@aws-sdk/client-s3` (the Worker bundle is now about 35 KiB), `scripts/mock-b2.mjs`, and all `B2_*` settings.

**Sign-in: admin password → Cloudflare Access**
- Removed the password form, `/api/admin/login`, D1 sessions and the login rate limit. Migration `0004` drops `admin_sessions`.
- The Worker verifies the Access JWT on `/admin` and every `/api/admin/*` call. Fails closed if Access is not configured.
- Admin writes moved to `/api/admin/projects`; the public `/api/projects` is read-only.
- Admin UI shows the signed-in email, a Sign out link, and a session-expired banner.

**Email**
- `sendEmail` uses Cloudflare Email Service when an `EMAIL` binding exists, otherwise Resend.

**Config you must set:** `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` (and optionally `ADMIN_EMAILS`) in `wrangler.jsonc`; create the R2 bucket; add the Access application. See README.

**Secrets to delete:** `ADMIN_PASSWORD`, `B2_KEY_ID`, `B2_APPLICATION_KEY`.

## Project page sections (Projects manager)

The Projects form now builds case-study pages like the reference screenshots:
a label above the title, description, challenge/solution, live link, then any
number of sections. Each section has a heading, a caption and either
screenshots or a video. Sections can be reordered with the arrows.

- `migrations/0007_project_sections.sql` adds `sections` and `eyebrow` to `projects`.
- `worker/index.js`: validates and stores sections, uploads media to R2, deletes removed media.
- `public/project.html`: renders the new layout. Old projects still display (their old screenshot groups are shown as sections).

Deploy: `npx wrangler d1 migrations apply apexsolutions-db --remote` then `npx wrangler deploy`.
Local: `npx wrangler d1 migrations apply apexsolutions-db --local` then `npm run dev`.
