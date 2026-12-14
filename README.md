> **Admin sign-in has changed:** follow ADMIN-LOGIN-SETUP.md. The Cloudflare Access notes below no longer apply.

# ApexSolutions: all on Cloudflare

One Cloudflare Worker serves the website, the API and the admin area — split across two
hostnames: `apexsolutions.co.ke` (public site) and `admin.apexsolutions.co.ke` (admin dashboard).

| Job | Cloudflare product |
| --- | --- |
| Website + API | Workers (static assets) |
| Projects, quote leads | D1 |
| Project images and videos | **R2** (binding `MEDIA`) |
| Admin sign-in | **Cloudflare Access** (Zero Trust) |
| Cron (abandoned-lead check) | Worker Cron Trigger |
| Lead emails (optional) | Email Service (beta) or Resend |

Nothing runs on Backblaze any more, and there is no admin password to remember or leak.

---

## One-time setup

### 1. Install and create the R2 bucket

```bash
npm install
npx wrangler r2 bucket create apexsolutions-media
```

Already created a bucket with another name? Put that name in `r2_buckets` in `wrangler.jsonc`.

### 2. Apply the database migrations

```bash
npx wrangler d1 migrations apply apexsolutions-db --remote
```

Migration `0004` removes the old `admin_sessions` table (it was only used by the password login).

### 3. Put the site and the admin area on their own hostnames

The website lives at `apexsolutions.co.ke`; the admin dashboard lives at `admin.apexsolutions.co.ke` — one
Worker answers both, routed by hostname in `worker/index.js`. Both zones need to already be on
Cloudflare (dashboard → **Websites**) in this account. Running `npx wrangler deploy` then creates
both Custom Domains automatically from the `routes` entries in `wrangler.jsonc` — no manual DNS
record is needed for `admin.apexsolutions.co.ke`; Cloudflare creates it as part of adding the Custom
Domain. If you ever rename the admin subdomain, update both the `ADMIN_HOST` var in
`wrangler.jsonc` and its `routes` entry to match.

### 4. Protect the admin area with Cloudflare Access

1. Cloudflare dashboard → **Zero Trust** → **Access controls → Applications** → **Add an application** → **Self-hosted**.
2. Name it `ApexSolutions admin`.
3. Add one **public hostname** destination: `admin.apexsolutions.co.ke` with path `/*`. Because the
   admin area now has its own subdomain, this single rule covers the dashboard page and every
   `/api/admin/*` call — there's no need for separate path-based rules on a shared hostname anymore.
   Do **not** use the Worker-wide "Enable Access" switch: it would lock the public website too.
4. Add a policy: **Allow**, include **Emails** and enter your own email (and your team's). Login method **One-time PIN** works out of the box: Access emails you a code. You can add Google or GitHub under *Settings → Authentication*.
5. Save, open the application, and copy its **Application Audience (AUD) tag**.
6. Your **team domain** is at *Zero Trust → Settings → Custom pages* (looks like `yourname.cloudflareaccess.com`).
7. Put both in `wrangler.jsonc`:

   ```jsonc
   "vars": {
     "ACCESS_TEAM_DOMAIN": "yourname.cloudflareaccess.com",
     "ACCESS_AUD": "the-long-aud-tag-you-copied",
     "ADMIN_EMAILS": ""
   }
   ```

   These are identifiers, not secrets, so they are safe in Git. `ADMIN_EMAILS` is an optional second allow-list (comma separated): leave it empty to trust the Access policy alone.

Until steps 5-7 are done the admin area stays **closed** (it shows a "not set up yet" page). It never falls back to open.

### 5. Move your existing media from Backblaze to R2

Uploaded files keep their key (`projects/<id>/<file>`), and the database stores only that key, so **copy the objects with the same names and nothing else changes**.

- Easiest: dashboard → **R2 → Data Migration** (Super Slurper) → source **S3-compatible**, endpoint `https://s3.eu-central-003.backblazeb2.com`, bucket `apexsolutions-media`, destination = your R2 bucket. You need a Backblaze key with read access for this one-off copy.
- Alternative: `rclone copy b2remote:apexsolutions-media r2remote:apexsolutions-media`.

No old projects to keep? Skip this step.

### 6. Deploy and clean up

```bash
npx wrangler deploy
npx wrangler secret delete ADMIN_PASSWORD
npx wrangler secret delete B2_KEY_ID
npx wrangler secret delete B2_APPLICATION_KEY
```

After you have checked that old images and videos load, delete the Backblaze bucket and its application key.

### 7. Check it is locked

```bash
curl -i https://admin.apexsolutions.co.ke/api/admin/leads
curl -i https://apexsolutions.co.ke/api/admin/leads
```

You must **not** get lead data from either. The first should redirect to your `cloudflareaccess.com`
login or return a 403; the second (the public site's hostname) should return a plain 404, since the
admin API no longer exists there at all. Then open `https://admin.apexsolutions.co.ke/` in a browser and sign in.

---

## Using the admin area

Open `https://admin.apexsolutions.co.ke/`. Access shows the login, then the page loads with **Signed in as you@example.com** and a **Sign out** link. Everything else works as before: create, edit, feature and delete projects, upload up to 8 images per group (8 MB each) and one MP4/WebM video (80 MB), and manage quote leads.

Videos are streamed through the Worker into R2. There are no presigned URLs and **no bucket CORS rules to configure** any more.

If your Access session expires while the page is open, a banner asks you to reload; reloading shows the login again.

## How sign-in is enforced

Access runs at Cloudflare's edge, in front of the Worker. On top of that, the Worker checks the signed token Access attaches (`Cf-Access-Jwt-Assertion`): signature (RS256, keys fetched from your team domain and cached), issuer, audience, expiry, and that it belongs to a person (not a service token). If you set `ADMIN_EMAILS` it also checks the email. Every admin request that changes data must send an `X-Apex-Admin: 1` header, which blocks cross-site request forgery.

## Local development

```bash
cp .dev.vars.example .dev.vars        # sets ACCESS_DEV_EMAIL so you skip the login on localhost
npx wrangler d1 migrations apply apexsolutions-db --local
npm run dev   # site at http://localhost:8787, admin at http://localhost:8787/admin
```

`npm run dev` simulates D1 and R2 on your machine (data lives in `.wrangler/`, which Git ignores) and serves the admin dashboard at `/admin` on localhost. `ACCESS_DEV_EMAIL` is only honoured when the request host is `localhost`; on a real hostname it does nothing.

## Lead emails (optional)

Quote leads are saved to D1 as customers fill in the form, and shown in the admin dashboard. Emails about abandoned leads can be sent two ways; with neither configured everything else still works.

- **Cloudflare Email Service** (beta, needs a domain on Cloudflare and the Workers Paid plan): uncomment `send_email` in `wrangler.jsonc`, then set `MAIL_FROM` (for example `ApexSolutions <quotes@yourdomain.com>`) and `LEADS_NOTIFY_EMAIL` as Worker secrets.
- **Resend**: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `LEADS_NOTIFY_EMAIL` as before.

If the `EMAIL` binding exists the Worker uses it; otherwise it falls back to Resend. Customer reminder emails are sent only to people who ticked the follow-up consent box.

> The public quote form still posts its message to Web3Forms. Leads are also stored in D1 by the Worker, so replacing Web3Forms later is possible, but it is not part of this change.

## API routes

Public:

- `GET /api/projects`, `GET /api/projects/:slug`
- `GET /media/projects/...` (R2, supports range requests for video)
- `POST /api/leads/save`, `POST /api/leads/complete` (rate limited)
- `GET /quote`, `GET /project/:slug`, `/robots.txt`, `/sitemap.xml`

Admin (Access sign-in required, and `X-Apex-Admin: 1` for anything that changes data):

- `GET /api/admin/me`
- `POST /api/admin/projects`, `PUT /api/admin/projects/:id`, `DELETE /api/admin/projects/:id`
- `PUT /api/admin/uploads/video?projectId=...` (raw video body; returns the key to submit with the project)
- `GET /api/admin/leads`, `PATCH /api/admin/leads/:id`

Project writes moved from `/api/projects` to `/api/admin/projects` so that one Access path rule (`/api/admin/*`) covers every admin action while the public project list stays open.

## Notes

- Workers accept request bodies up to 100 MB on the Free and Pro plans, which is why the video limit is 80 MB.
- Project case-study pages, the SEO endpoints and the 15-minute lead cron are unchanged.
- To compress a video before uploading: `ffmpeg -i input.mp4 -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart output-web.mp4`
