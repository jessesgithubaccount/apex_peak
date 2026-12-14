import { adminSession, handleAdminAuth, loginPage } from "./admin-auth.js";
import { SITE, siteOrigin, isCanonicalHost, SERVICE_PAGES, findServicePage, renderServicePage, renderServicesHub, renderHomePrerender, renderHomeLinks, HOME_CSS, homeSchema, projectSchema, robotsTxt, sitemapXml, llmsTxt } from "./seo.js";
import { handleCourseAdmin, handleCoursePublic, purgeRemovedCourses, isCourseCover } from "./course-lessons.js";
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
const now = () => new Date().toISOString();
class HttpError extends Error { constructor(message, status = 400) { super(message); this.name = "HttpError"; this.status = status; } }
const randomToken = (n = 32) => {
  const b = new Uint8Array(n); crypto.getRandomValues(b);
  return [...b].map(x => x.toString(16).padStart(2, "0")).join("");
};
async function digest(value) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
function slugify(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project"; }
function parseProject(row) {
  if (!row) return null;
  const p = { ...row, homeImages: JSON.parse(row.home_images || "[]"), serviceImages: JSON.parse(row.service_images || "[]"),
    otherImages: JSON.parse(row.other_images || "[]"), images: JSON.parse(row.images || "[]"),
    testimonials: JSON.parse(row.testimonials || "[]"), featured: !!row.featured,
    sections: JSON.parse(row.sections || "[]"), eyebrow: row.eyebrow || "" };
  p.video = row.video || ""; p.createdAt = row.created_at; delete p.created_at;
  delete p.home_images; delete p.service_images; delete p.other_images; delete p.testimonials_json;
  return p;
}
const columns = `id,slug,title,category,client,description,challenge,solution,link,featured,home_images,service_images,other_images,images,video,testimonials,created_at,sections,eyebrow`;
function toRow(p) {
  return [p.id,p.slug,p.title,p.category,p.client,p.description,p.challenge,p.solution,p.link,p.featured?1:0,
    JSON.stringify(p.homeImages),JSON.stringify(p.serviceImages),JSON.stringify(p.otherImages),JSON.stringify(p.images),
    p.video,JSON.stringify(p.testimonials),p.createdAt,JSON.stringify(p.sections || []),p.eyebrow || ""];
}
async function listProjects(env) {
  const { results = [] } = await env.DB.prepare(`SELECT ${columns} FROM projects ORDER BY featured DESC, created_at DESC`).all();
  return results.map(parseProject);
}
async function getProject(env, slug) {
  const row = await env.DB.prepare(`SELECT ${columns} FROM projects WHERE slug=? OR id=? LIMIT 1`).bind(slug,slug).first();
  return parseProject(row);
}
// ---------------------------------------------------------------------------
// Admin sign-in: Cloudflare Access
//
// Cloudflare Access (Zero Trust) handles the login screen, identity providers
// and sessions in front of /admin and /api/admin/*. Access adds a signed JWT to
// every request that gets through, in the Cf-Access-Jwt-Assertion header. The
// Worker still verifies that JWT itself (signature, issuer, audience, expiry),
// so the admin area stays closed even if an Access rule is misconfigured.
// ---------------------------------------------------------------------------
function readCookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > -1 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}
// Returns { email } for a signed-in admin, or null.
async function adminIdentity(request, env) {
  const host = new URL(request.url).hostname;
  // Local development only (wrangler dev). Never active on a real hostname.
  if (env.ACCESS_DEV_EMAIL && ["localhost", "127.0.0.1", "[::1]"].includes(host)) return { email: String(env.ACCESS_DEV_EMAIL), dev: true };
  return adminSession(request, env);
}
async function requireAdmin(request, env) {
  const who = await adminIdentity(request, env);
  if (!who) throw new HttpError("Please sign in again.", 401);
  // Anything that changes data must carry a custom header. Cross-site pages cannot add one, which blocks CSRF.
  if (!["GET", "HEAD"].includes(request.method) && request.headers.get("x-apex-admin") !== "1") throw new HttpError("Missing admin request header.", 403);
  return who;
}
function setupPage(message, status = 503) {
  const body = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Admin sign-in</title><body style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:12vh auto;padding:0 20px;color:#101114"><h1 style="font-size:24px">Admin area</h1><p style="line-height:1.6">${htmlEscape(message)}</p></body>`;
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
}

// ---------------------------------------------------------------------------
// Media storage: Cloudflare R2 (binding: MEDIA)
// ---------------------------------------------------------------------------
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";
const MEDIA_KEY_RE = /^(?:projects\/[a-zA-Z0-9_-]{12,80}|courses\/[a-z0-9][a-z0-9-]{0,39})\/[a-zA-Z0-9._-]+$/;
function responseError(message, status = 400) { return json({ error: message }, status); }
function assetURL(key) { return "/media/" + key.split("/").map(encodeURIComponent).join("/"); }
function mediaBucket(env) {
  if (!env.MEDIA) throw new Error("The R2 bucket binding MEDIA is missing. Check r2_buckets in wrangler.jsonc.");
  return env.MEDIA;
}
async function saveFiles(form, env, id) {
  const result = { homeImages: [], serviceImages: [], otherImages: [], video: "" };
  const groups = [["homeImages",8],["serviceImages",8],["otherImages",8],["video",1]];
  for (const [name,max] of groups) {
    const files = form.getAll(name).filter(x => x instanceof File && x.size > 0);
    if (files.length > max) throw new HttpError(`${name}: maximum ${max} file(s).`);
    for (const file of files) {
      const isImage = /^image\/(jpeg|png|webp|gif)$/.test(file.type);
      const isVideo = file.type === "video/mp4" || file.type === "video/webm";
      if (!isImage && !isVideo) throw new HttpError("Only JPG, PNG, WebP, GIF, MP4 and WebM files are accepted.");
      if (isImage && file.size > MAX_IMAGE_BYTES) throw new HttpError("Each image must be 8 MB or smaller.");
      if (isVideo && file.size > MAX_VIDEO_BYTES) throw new HttpError("The video must be 80 MB or smaller.");
      if (name === "video" && !isVideo || name !== "video" && !isImage) throw new HttpError(`Invalid file type in ${name}.`);
      const ext = ({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","video/mp4":"mp4","video/webm":"webm" })[file.type];
      const key = `projects/${id}/${randomToken(12)}.${ext}`;
      await mediaBucket(env).put(key, file, { httpMetadata: { contentType: file.type, cacheControl: MEDIA_CACHE_CONTROL } });
      if (name === "video") result.video = assetURL(key); else result[name].push(assetURL(key));
    }
  }
  return result;
}
function mediaKeys(project) {
  return [...(project.homeImages || []), ...(project.serviceImages || []), ...(project.otherImages || []), project.video || "",
    ...(project.sections || []).flatMap(sec => sec.media || [])]
    .filter(x => x.startsWith("/media/")).map(x => decodeURIComponent(x.slice(7)));
}
function projectMediaPrefix(id) { return `projects/${id}/`; }
function urlToMediaKey(value) {
  if (typeof value !== "string" || !value.startsWith("/media/")) return null;
  try { return decodeURIComponent(value.slice(7)); } catch { return null; }
}
async function removeMedia(env, project, urls = null) {
  const candidates = urls || mediaKeys(project).map(assetURL);
  const keys = candidates.map(urlToMediaKey).filter(Boolean);
  const prefix = projectMediaPrefix(project.id);
  if (keys.some(key => !key.startsWith(prefix))) throw new HttpError("Invalid media removal request.", 400);
  if (!keys.length) return;
  await mediaBucket(env).delete(keys);
}
// The browser sends the video straight to this Worker, which streams it into R2.
// No presigned URLs and no bucket CORS rules are needed any more.
async function uploadVideo(request, env, url) {
  const projectId = url.searchParams.get("projectId") || crypto.randomUUID();
  if (!/^[a-zA-Z0-9_-]{12,80}$/.test(projectId)) throw new HttpError("Invalid project reference.");
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!/^video\/(mp4|webm)$/.test(type)) throw new HttpError("Only MP4 and WebM videos are accepted.");
  const size = Number(request.headers.get("content-length"));
  if (!Number.isInteger(size) || size < 1) throw new HttpError("The upload must include a Content-Length.", 411);
  if (size > MAX_VIDEO_BYTES) throw new HttpError("The video must be 80 MB or smaller.", 413);
  if (!request.body) throw new HttpError("No video was received.");
  const key = `${projectMediaPrefix(projectId)}${randomToken(12)}.${type === "video/mp4" ? "mp4" : "webm"}`;
  const stored = await mediaBucket(env).put(key, request.body, { httpMetadata: { contentType: type, cacheControl: MEDIA_CACHE_CONTROL } });
  if (stored.size > MAX_VIDEO_BYTES) { await mediaBucket(env).delete(key); throw new HttpError("The video must be 80 MB or smaller.", 413); }
  return json({ key, mediaUrl: assetURL(key), projectId });
}
function resolveRange(range, size) {
  let start, end;
  if (typeof range?.suffix === "number") { start = Math.max(0, size - range.suffix); end = size - 1; }
  else { start = typeof range?.offset === "number" ? range.offset : 0; end = typeof range?.length === "number" ? start + range.length - 1 : size - 1; }
  end = Math.min(end, size - 1);
  return start >= size || start > end ? null : { start, end };
}
// Public, read-only. Supports byte ranges (Safari/iOS video) and conditional requests.
async function serveMedia(request, env, key) {
  const bucket = mediaBucket(env);
  const rangeHeader = request.headers.get("range");
  let object;
  try {
    object = request.method === "HEAD" ? await bucket.head(key) : await bucket.get(key, { range: request.headers, onlyIf: request.headers });
  } catch (error) {
    if (rangeHeader) {
      const meta = await bucket.head(key);
      if (!meta) return new Response("Not found", { status: 404 });
      return new Response("Requested range not satisfiable", { status: 416, headers: { "content-range": `bytes */${meta.size}` } });
    }
    throw error;
  }
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("accept-ranges", "bytes");
  if (!headers.has("cache-control")) headers.set("cache-control", MEDIA_CACHE_CONTROL);
  if (request.method === "HEAD") { headers.set("content-length", String(object.size)); return new Response(null, { status: 200, headers }); }
  if (!object.body) return new Response(null, { status: 304, headers }); // If-None-Match matched
  const requestedStart = /^bytes=(\d+)-/.exec(rangeHeader || "");
  if (requestedStart && Number(requestedStart[1]) >= object.size) return new Response("Requested range not satisfiable", { status: 416, headers: { "content-range": `bytes */${object.size}` } });
  if (rangeHeader && object.range) {
    const resolved = resolveRange(object.range, object.size);
    if (!resolved) return new Response("Requested range not satisfiable", { status: 416, headers: { "content-range": `bytes */${object.size}` } });
    headers.set("content-range", `bytes ${resolved.start}-${resolved.end}/${object.size}`);
    return new Response(object.body, { status: 206, headers });
  }
  return new Response(object.body, { status: 200, headers });
}
async function serveAsset(request, env) {
  return env.ASSETS.fetch(request);
}

// ---------------------------------------------------------------------------
// Receipts (admin screen: Business metrics)
//
// Admins upload receipts by hand; the Business metrics screen adds them up to show revenue and customers.
//   Rows    D1 table `receipts` (see migrations/0009_receipts.sql). Money is stored as whole cents.
//   Files   a photo or PDF per receipt, kept privately in R2 under receipts/<id>/. The public /media route
//           only serves projects/, so these files can only be opened through the admin-only route below.
//
//   GET    /api/admin/receipts            list every receipt
//   POST   /api/admin/receipts            add a receipt (multipart form, optional file)
//   PUT    /api/admin/receipts/<id>       change a receipt, replace or remove its file
//   DELETE /api/admin/receipts/<id>       delete a receipt and its file
//   GET    /api/admin/receipts/<id>/file  open the receipt's photo or PDF
//
// Every route needs the Cloudflare Access sign-in and the X-Apex-Admin header (checked before this code runs).
// ---------------------------------------------------------------------------

const RECEIPT_METHODS = ["M-Pesa", "Bank transfer", "Cash", "Card", "Cheque", "Other"];
// Allowed file types and the extension each is stored with. The type comes from the upload itself.
const RECEIPT_FILE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};
const MAX_RECEIPT_BYTES = 8 * 1024 * 1024; // 8 MB per file
const MAX_RECEIPT_CENTS = 100000000000; // KES 1,000,000,000: a sanity ceiling that catches typing slips

const INSERT_RECEIPT_SQL = `
  INSERT INTO receipts (
    id, receipt_no, receipt_date, amount_cents, currency,
    customer_name, customer_email, customer_phone, lead_id,
    service, payment_method, payment_ref, notes,
    file_key, file_name, file_type, file_size,
    created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, 'KES', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

const UPDATE_RECEIPT_SQL = `
  UPDATE receipts SET
    receipt_no = ?, receipt_date = ?, amount_cents = ?,
    customer_name = ?, customer_email = ?, customer_phone = ?, lead_id = ?,
    service = ?, payment_method = ?, payment_ref = ?, notes = ?,
    file_key = ?, file_name = ?, file_type = ?, file_size = ?,
    updated_at = ?
  WHERE id = ?`;

/** A database row as the admin page receives it: friendly names, and the amount in shillings instead of cents. */
function receiptOut(r) {
  return {
    id: r.id,
    receiptNo: r.receipt_no,
    date: r.receipt_date,
    amount: r.amount_cents / 100,
    currency: r.currency,
    customerName: r.customer_name,
    customerEmail: r.customer_email,
    customerPhone: r.customer_phone,
    leadId: r.lead_id || "",
    service: r.service,
    method: r.payment_method,
    ref: r.payment_ref,
    notes: r.notes,
    hasFile: !!r.file_key,
    fileName: r.file_name,
    fileType: r.file_type,
    fileSize: r.file_size,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/**
 * Reads and checks the text fields of the form. Throws an HttpError with a plain-English message
 * when something is wrong. The customer is checked later, in resolveReceiptCustomer().
 */
function parseReceiptForm(form) {
  // Date: a real calendar day, and not in the future (36 hours of slack covers time zones ahead of UTC).
  const date = txt(form.get("date"), 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z")))
    throw new HttpError("Choose the date on the receipt.");
  if (date > new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10))
    throw new HttpError("The receipt date cannot be in the future.");

  // Amount: digits with at most 2 decimals (commas and spaces are ignored), stored as whole cents.
  const rawAmount = String(form.get("amount") ?? "").replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(rawAmount))
    throw new HttpError("Enter the amount as a positive number, for example 15000 or 15000.50.");
  const cents = Math.round(Number(rawAmount) * 100);
  if (!(cents > 0) || cents > MAX_RECEIPT_CENTS) throw new HttpError("That amount is not valid.");

  const email = txt(form.get("customerEmail"), 200).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError("The customer email is not valid.");

  const method = txt(form.get("method"), 40);
  if (method && !RECEIPT_METHODS.includes(method)) throw new HttpError("Choose a payment method from the list.");

  return {
    date,
    cents,
    email,
    method,
    customerName: txt(form.get("customerName"), 200),
    receiptNo: txt(form.get("receiptNo"), 60),
    customerPhone: txt(form.get("customerPhone"), 60),
    leadId: txt(form.get("leadId"), 80),
    service: txt(form.get("service"), 200),
    ref: txt(form.get("ref"), 80),
    notes: txt(form.get("notes"), 2000),
  };
}

/**
 * Links the receipt to a quote request when one is chosen, filling in any customer details left blank
 * from it, then makes sure the receipt can be counted against somebody. Returns the lead id, or null.
 * Changes `v` (the parsed form) in place.
 */
async function resolveReceiptCustomer(env, v) {
  let leadId = null;
  if (v.leadId) {
    const lead = await env.DB.prepare("SELECT id,first_name,last_name,email,phone FROM quote_leads WHERE id=?")
      .bind(v.leadId)
      .first();
    if (!lead) throw new HttpError("That customer request no longer exists.");
    leadId = lead.id;
    if (!v.customerName) v.customerName = `${lead.first_name} ${lead.last_name}`.trim();
    if (!v.email) v.email = String(lead.email || "").toLowerCase();
    if (!v.customerPhone) v.customerPhone = lead.phone || "";
  }
  if (!v.customerName && !v.email)
    throw new HttpError("Enter the customer's name (or email) so the receipt can be counted against them.");
  return leadId;
}

/** The uploaded file from the form after checking its type and size, or null when none was attached. */
async function receiptFileFromForm(form) {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return null;
  if (!RECEIPT_FILE_TYPES[file.type]) throw new HttpError("Receipts can be uploaded as JPG, PNG, WebP, GIF or PDF files.");
  if (file.size > MAX_RECEIPT_BYTES) throw new HttpError("The receipt file must be 8 MB or smaller.");
  return file;
}

/**
 * Saves the file in R2 under receipts/<id>/<random>.<ext>. The random part means the address cannot be guessed
 * and a replacement never overwrites the old file. Returns what the database row needs to remember about it.
 */
async function storeReceiptFile(env, id, file) {
  const key = `receipts/${id}/${randomToken(12)}.${RECEIPT_FILE_TYPES[file.type]}`;
  await mediaBucket(env).put(key, file, {
    httpMetadata: { contentType: file.type, cacheControl: "private, no-store" },
  });
  return {
    key,
    name: String(file.name || "receipt")
      .replace(/[^\w.\- ]+/g, "_")
      .slice(0, 120),
    type: file.type,
    size: file.size,
  };
}

/** Removes a stored file. Only keys inside this receipt's own folder are ever deleted. A failure is logged, not thrown. */
async function deleteReceiptFile(env, id, key) {
  if (!key || !key.startsWith(`receipts/${id}/`)) return;
  await mediaBucket(env)
    .delete(key)
    .catch((error) => console.error("Receipt file not removed:", error));
}

/** Refuses a receipt number that is already recorded, so the same receipt is never counted twice. */
async function assertReceiptNoIsNew(env, receiptNo, exceptId = "") {
  if (!receiptNo) return;
  const dupe = await env.DB.prepare("SELECT id FROM receipts WHERE lower(receipt_no)=lower(?) AND id<>?")
    .bind(receiptNo, exceptId)
    .first();
  if (dupe)
    throw new HttpError(
      exceptId
        ? `Receipt number ${receiptNo} is already recorded on another receipt.`
        : `Receipt number ${receiptNo} is already recorded. Open it from the list to change it.`,
      409
    );
}

async function listReceipts(env) {
  const { results = [] } = await env.DB.prepare(
    "SELECT * FROM receipts ORDER BY receipt_date DESC, created_at DESC LIMIT 10000"
  ).all();
  return json(results.map(receiptOut));
}

/** Streams a receipt's photo or PDF. Served inline, never cached, and locked down so the file cannot run anything. */
async function serveReceiptFile(env, id) {
  const row = await env.DB.prepare("SELECT file_key,file_name,file_type FROM receipts WHERE id=?").bind(id).first();
  if (!row || !row.file_key || !row.file_key.startsWith(`receipts/${id}/`)) return new Response("Not found", { status: 404 });
  const object = await mediaBucket(env).get(row.file_key);
  if (!object) return new Response("Not found", { status: 404 });
  return new Response(object.body, {
    status: 200,
    headers: {
      "content-type": row.file_type || "application/octet-stream",
      "content-disposition": `inline; filename="${(row.file_name || "receipt").replace(/"/g, "")}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

async function createReceipt(request, env, admin) {
  const form = await request.formData();
  const v = parseReceiptForm(form);
  const file = await receiptFileFromForm(form);
  await assertReceiptNoIsNew(env, v.receiptNo);
  const leadId = await resolveReceiptCustomer(env, v);

  const id = crypto.randomUUID();
  const stamp = now();
  const saved = file ? await storeReceiptFile(env, id, file) : null;
  try {
    await env.DB.prepare(INSERT_RECEIPT_SQL)
      .bind(
        id, v.receiptNo, v.date, v.cents,
        v.customerName, v.email, v.customerPhone, leadId,
        v.service, v.method, v.ref, v.notes,
        saved?.key || "", saved?.name || "", saved?.type || "", saved?.size || 0,
        admin.email, stamp, stamp
      )
      .run();
  } catch (error) {
    // The row was not saved, so do not leave its file behind in R2.
    if (saved) await deleteReceiptFile(env, id, saved.key);
    throw error;
  }
  const row = await env.DB.prepare("SELECT * FROM receipts WHERE id=?").bind(id).first();
  return json(receiptOut(row), 201);
}

async function updateReceipt(request, env, id) {
  const existing = await env.DB.prepare("SELECT * FROM receipts WHERE id=?").bind(id).first();
  if (!existing) throw new HttpError("Receipt not found.", 404);
  const form = await request.formData();
  const v = parseReceiptForm(form);
  const file = await receiptFileFromForm(form);
  await assertReceiptNoIsNew(env, v.receiptNo, id);
  const leadId = await resolveReceiptCustomer(env, v);

  // The file stays as it is unless a new one is uploaded or "remove" is ticked.
  let { file_key: fileKey, file_name: fileName, file_type: fileType, file_size: fileSize } = existing;
  let oldKey = ""; // the file to delete once the row has been updated
  let saved = null;
  if (file) {
    saved = await storeReceiptFile(env, id, file);
    oldKey = existing.file_key;
    ({ key: fileKey, name: fileName, type: fileType, size: fileSize } = saved);
  } else if (String(form.get("removeFile") || "") === "1" && existing.file_key) {
    oldKey = existing.file_key;
    [fileKey, fileName, fileType, fileSize] = ["", "", "", 0];
  }

  try {
    await env.DB.prepare(UPDATE_RECEIPT_SQL)
      .bind(
        v.receiptNo, v.date, v.cents,
        v.customerName, v.email, v.customerPhone, leadId,
        v.service, v.method, v.ref, v.notes,
        fileKey, fileName, fileType, fileSize,
        now(), id
      )
      .run();
  } catch (error) {
    if (saved) await deleteReceiptFile(env, id, saved.key); // drop the new file, the old one is still in use
    throw error;
  }
  await deleteReceiptFile(env, id, oldKey);
  const row = await env.DB.prepare("SELECT * FROM receipts WHERE id=?").bind(id).first();
  return json(receiptOut(row));
}

async function deleteReceipt(env, id) {
  const existing = await env.DB.prepare("SELECT file_key FROM receipts WHERE id=?").bind(id).first();
  if (!existing) throw new HttpError("Receipt not found.", 404);
  await env.DB.prepare("DELETE FROM receipts WHERE id=?").bind(id).run();
  await deleteReceiptFile(env, id, existing.file_key);
  return json({ ok: true });
}

/**
 * Routes /api/admin/receipts requests to the functions above.
 * Returns null when the path or method is not one of the receipt routes, so the caller can answer 404.
 */
async function handleReceipts(request, env, path, admin) {
  const method = request.method;
  if (path === "/api/admin/receipts") {
    if (method === "GET") return listReceipts(env);
    if (method === "POST") return createReceipt(request, env, admin);
    return null;
  }
  const file = /^\/api\/admin\/receipts\/([A-Za-z0-9_-]{8,80})\/file$/.exec(path);
  if (file && method === "GET") return serveReceiptFile(env, file[1]);
  const one = /^\/api\/admin\/receipts\/([A-Za-z0-9_-]{8,80})$/.exec(path);
  if (one && method === "PUT") return updateReceipt(request, env, one[1]);
  if (one && method === "DELETE") return deleteReceipt(env, one[1]);
  return null;
}

// ---------------------------------------------------------------------------
// Editable site content (admin: Site text, Services, Courses). Stored in D1 table site_content.
// ---------------------------------------------------------------------------
const SITE_KEYS = ["texts", "services", "courses", "titles"];
const COURSE_ART = ["web", "biz", "deploy", "chip", "chat", "ai", "cloud"];
const TITLE_KEYS = ["home","about","services","elearning","contact","book","privacy","terms","iceydrops","bmev","apexsite","description"];
async function readSite(env) {
  const out = {};
  try {
    const { results = [] } = await env.DB.prepare("SELECT key, value FROM site_content").all();
    for (const r of results) { try { out[r.key] = JSON.parse(r.value); } catch {} }
  } catch (error) { console.error("site_content unavailable (run migration 0008):", error?.message || error); }
  return out;
}
const txt = (v, max) => String(v ?? "").replace(/\u0000/g, "").trim().slice(0, max);
const newLectureId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(x => (x % 36).toString(36)).join("");
const slug = (v) => String(v ?? "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const safeLabel = (v, max) => txt(v, max).replace(/[<>"'&`]/g, "");
const lines = (v, maxItems, maxLen) => (Array.isArray(v) ? v : []).map(x => txt(x, maxLen)).filter(Boolean).slice(0, maxItems);
function cleanSiteValue(key, v) {
  if (key === "texts") {
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new HttpError("Texts must be an object.");
    const out = {};
    for (const [k, val] of Object.entries(v).slice(0, 600)) {
      const kk = txt(k, 800).replace(/\s+/g, " "), vv = txt(val, 3000).replace(/\s+/g, " ");
      if (kk && vv && kk !== vv) out[kk] = vv;
    }
    return out;
  }
  if (key === "titles") {
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new HttpError("Titles must be an object.");
    const out = {};
    for (const k of TITLE_KEYS) { const val = txt(v[k], k === "description" ? 320 : 140).replace(/\s+/g, " "); if (val) out[k] = val; }
    return out;
  }
  if (!Array.isArray(v)) throw new HttpError("Expected a list.");
  if (key === "services") {
    const seen = new Set();
    return v.slice(0, 30).map((x, i) => {
      const title = txt(x?.title, 120); if (!title) throw new HttpError(`Service ${i + 1} needs a title.`);
      let id = slug(x?.id) || slug(title) || `service-${i + 1}`; while (seen.has(id)) id += "-2"; seen.add(id);
      const price = x?.price === null || x?.price === "" || x?.price === undefined ? null : Math.round(Number(x.price));
      if (price !== null && !(price >= 0 && price <= 100000000)) throw new HttpError(`Service “${title}” has an invalid price.`);
      return { id, title, desc: txt(x?.desc, 500), tag: txt(x?.tag, 30), price, plus: x?.plus === true, note: txt(x?.note, 300), onSite: x?.onSite !== false, inQuote: x?.inQuote !== false };
    });
  }
  if (key === "courses") {
    const seen = new Set();
    return v.slice(0, 60).map((c, i) => {
      const title = txt(c?.title, 140); if (!title) throw new HttpError(`Course ${i + 1} needs a title.`);
      let id = slug(c?.id) || slug(title) || `course-${i + 1}`; while (seen.has(id)) id += "-2"; seen.add(id);
      const lectureIds = new Set();
      const sections = (Array.isArray(c?.sections) ? c.sections : []).slice(0, 30).map(sec => {
        const st = txt(Array.isArray(sec) ? sec[0] : sec?.title, 140);
        const rows = (Array.isArray(sec) ? sec[1] : sec?.lectures) || [];
        const lec = (Array.isArray(rows) ? rows : []).slice(0, 60).map(l => {
          const lt = txt(Array.isArray(l) ? l[0] : l?.title, 180), mins = Math.round(Number(Array.isArray(l) ? l[1] : l?.minutes));
          // Third item is the lecture's id: it links the lecture to its lesson blocks in course_content.
          let lid = String(Array.isArray(l) ? l[2] : l?.id || ""); if (!/^[a-z0-9]{4,24}$/.test(lid) || lectureIds.has(lid)) lid = newLectureId(); lectureIds.add(lid);
          return lt ? [lt, mins >= 1 && mins <= 600 ? mins : 5, lid] : null;
        }).filter(Boolean);
        return st ? [st, lec] : null;
      }).filter(Boolean);
      return {
        id, cat: safeLabel(c?.cat, 40) || "General", tone: ["", "b", "c"].includes(c?.tone) ? c.tone : "",
        art: COURSE_ART.includes(c?.art) ? c.art : "biz", level: safeLabel(c?.level, 30) || "Beginner", title,
        sub: txt(c?.sub, 500), learn: lines(c?.learn, 20, 220), reqs: lines(c?.reqs, 20, 220),
        desc: lines(c?.desc, 12, 2000), who: lines(c?.who, 20, 220), sections,
        cover: isCourseCover(c?.cover, id), open: c?.open === true
      };
    });
  }
  throw new HttpError("Unknown content type.");
}
const escHtml = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Services/courses shown in SEO output: the admin-managed lists, or the shipped defaults when none were saved yet.
async function seoData(env, url, request) {
  const site = await readSite(env);
  let defaults = {};
  if (!Array.isArray(site.services) || !site.services.length || !Array.isArray(site.courses)) {
    try { const r = await serveAsset(new Request(new URL("/site-defaults.json", url), request), env); if (r.ok) defaults = await r.json(); } catch {}
  }
  const services = Array.isArray(site.services) && site.services.length ? site.services : (defaults.services || []);
  const courses = Array.isArray(site.courses) ? site.courses : (defaults.courses || []);
  let projects = [];
  try { projects = await listProjects(env); } catch (error) { console.error("projects unavailable for SEO:", error?.message || error); }
  return { site, services, courses, projects };
}
async function renderSitePage(request, env, url, { edit = false } = {}) {
  const response = await serveAsset(new Request(new URL("/legacy.html", url), request), env);
  if (!response.ok) return response;
  let html = await response.text();
  const { site, services: seoServices, courses: seoCourses, projects: seoProjects } = await seoData(env, url, request);
  const origin = siteOrigin(env);
  const data = JSON.stringify(site).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  html = html.replace("<head>", () => `<head><script>window.__SITE=${data};</script>`);
  const t = site.titles || {};
  if (t.home) html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escHtml(t.home)}</title>`)
    .replace(/<meta property="og:title" content="[^"]*">/, () => `<meta property="og:title" content="${escHtml(t.home)}">`);
  if (t.description) html = html.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${escHtml(t.description)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, () => `<meta property="og:description" content="${escHtml(t.description)}">`);
  const scripts = '<script src="/site-content.js"></script>' + (edit ? '<script src="/site-editor.js"></script>' : "");
  if (!edit) {
    const ogImage = `${origin}/og-image.png`;
    const pageTitle = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "ApexSolutions";
    const pageDesc = (html.match(/<meta name="description" content="([^"]*)">/) || [])[1] || "";
    // Rich structured data replaces the single static JSON-LD block (organisation, services catalogue, website).
    html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => `<script type="application/ld+json">${JSON.stringify(homeSchema(origin, seoServices)).replace(/</g, "\\u003c")}</script>`);
    html = html.replace("</head>", () => `<link rel="canonical" href="${origin}/"><meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"><meta property="og:url" content="${origin}/"><meta name="twitter:title" content="${pageTitle}"><meta name="twitter:description" content="${pageDesc}">${HOME_CSS}</head>`);
    // Crawler-readable copy: most AI crawlers do not run JavaScript. React replaces this block on load.
    html = html.replace('<div id="root"></div>', () => `<div id="root">${renderHomePrerender(origin, seoServices, seoProjects, seoCourses)}</div>`);
    html = html.replace(/<meta property="og:image" content="[^"]*">/, () =>
      `<meta property="og:image" content="${ogImage}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` +
      `<meta property="og:image:alt" content="ApexSolutions: websites, business systems and cloud services in Nairobi, Kenya"><meta name="twitter:image" content="${ogImage}">`);
  }
  const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" };
  if (edit || !isCanonicalHost(url, origin)) headers["x-robots-tag"] = "noindex, nofollow";
  return new Response(html.replace("</body>", () => scripts + (edit ? "" : renderHomeLinks()) + "</body>"), { status: response.status, headers });
}
const LEAD_FIELDS = ["firstName","lastName","email","phone","whatsappNumber","phoneOnWhatsapp","location","service","message","step","stepIndex","consentFollowup"];
function cleanLead(input) {
  const out = {};
  for (const key of LEAD_FIELDS) {
    const value = input?.[key];
    if (key === "stepIndex") out[key] = Math.max(0, Math.min(20, Number(value) || 0));
    else if (key === "consentFollowup") out[key] = value === true;
    else out[key] = String(value ?? "").trim().slice(0, key === "message" ? 5000 : 500);
  }
  out.email = out.email.toLowerCase();
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) out.email = "";
  return out;
}
// ---------------------------------------------------------------------------
// Customer accounts + orders
//
// An account is created ONLY when a visitor finishes the Get Quote form
// (POST /api/leads/complete). Partial progress (/api/leads/save) never carries
// or stores a password and never creates an account.
// ---------------------------------------------------------------------------
const PBKDF2_ITERATIONS = 100000; // the maximum the Workers runtime allows
const SESSION_COOKIE = "apx_session";
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const ORDER_STATUSES = ["requested", "in_progress", "delivered"];
const bytesToHex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
const hexToBytes = hex => Uint8Array.from(hex.match(/../g) || [], h => parseInt(h, 16));
async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(await pbkdf2(password, salt, PBKDF2_ITERATIONS))}`;
}
async function verifyPassword(password, stored) {
  const [scheme, iter, saltHex, hashHex] = String(stored || "").split("$");
  if (scheme !== "pbkdf2" || !saltHex || !hashHex) return false;
  const actual = bytesToHex(await pbkdf2(password, hexToBytes(saltHex), Number(iter) || PBKDF2_ITERATIONS));
  return safeEqual(actual, hashHex);
}
function validatePassword(password) {
  if (typeof password !== "string" || password.length < 8) throw new HttpError("Your password must be at least 8 characters.");
  if (password.length > 200) throw new HttpError("Your password is too long (200 characters maximum).");
}
function sessionCookie(request, token, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
async function createSession(env, userId) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare("INSERT INTO user_sessions (token_hash,user_id,expires_at) VALUES (?,?,?)").bind(await digest(token), userId, expires).run();
  return token;
}
async function currentUser(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return await env.DB.prepare(`SELECT u.id,u.email,u.first_name,u.last_name FROM user_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>?`).bind(await digest(token), now()).first() || null;
}
function withCookie(response, cookie) {
  const out = new Response(response.body, response);
  out.headers.append("set-cookie", cookie);
  return out;
}
const LEAD_UPSERT = `INSERT INTO quote_leads
    (id,first_name,last_name,email,phone,whatsapp_number,phone_on_whatsapp,location,service,message,step,step_index,status,consent_followup,data_json,created_at,updated_at,completed_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,email=excluded.email,phone=excluded.phone,
    whatsapp_number=excluded.whatsapp_number,phone_on_whatsapp=excluded.phone_on_whatsapp,location=excluded.location,service=excluded.service,
    message=excluded.message,step=excluded.step,step_index=excluded.step_index,status=excluded.status,consent_followup=excluded.consent_followup,
    data_json=excluded.data_json,updated_at=excluded.updated_at,completed_at=COALESCE(excluded.completed_at,quote_leads.completed_at)`;
async function saveLead(request, env, completed=false) {
  const raw = await request.text();
  if (raw.length > 16000) return responseError("Lead data is too large.",413);
  let body; try { body = JSON.parse(raw); } catch { return responseError("Invalid JSON."); }
  const id = String(body.id || "");
  if (!/^[a-zA-Z0-9_-]{12,80}$/.test(id)) return responseError("Invalid lead reference.");
  const d = cleanLead(body.data || {}), stamp = now();
  const exists = await env.DB.prepare("SELECT id, created_at, status FROM quote_leads WHERE id=?").bind(id).first();
  const created = exists?.created_at || stamp;
  const leadValues = status => [id,d.firstName,d.lastName,d.email,d.phone,d.whatsappNumber,d.phoneOnWhatsapp,d.location,d.service,d.message,d.step,d.stepIndex,status,d.consentFollowup?1:0,JSON.stringify(d),created,stamp,completed?stamp:null];

  if (!completed) {
    // A lead that was already completed must not slide back to "in_progress" because of a late autosave.
    if (exists && exists.status !== "in_progress" && exists.status !== "abandoned") return json({ok:true,id,status:exists.status});
    await env.DB.prepare(LEAD_UPSERT).bind(...leadValues("in_progress")).run();
    return json({ok:true,id,status:"in_progress"});
  }

  // ---- Completing the form: this is the only place an account can be created ----
  const password = typeof body.password === "string" ? body.password : "";
  validatePassword(password);
  if (!d.email) throw new HttpError("A valid email address is required.");
  if (!d.firstName || !d.service) throw new HttpError("Please complete the quote form before sending.");

  let user = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(d.email).first();
  let accountCreated = false;
  if (user) {
    // Someone already has an account for this email: the password must match, otherwise anyone could attach orders to it.
    const retry = await rateLimit(env, `pw-email:${await digest(d.email)}`, 10, 900);
    if (retry) return new Response(JSON.stringify({ error: "Too many attempts. Please wait a few minutes and try again." }), { status: 429, headers: { ...JSON_HEADERS, "retry-after": String(retry) } });
    if (!(await verifyPassword(password, user.password_hash))) {
      return responseError("An account already exists for this email. Enter that account's password to continue, or use a different email address.", 409);
    }
  } else {
    const hash = await hashPassword(password);
    await env.DB.prepare("INSERT OR IGNORE INTO users (id,email,first_name,last_name,password_hash,created_at) VALUES (?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), d.email, d.firstName, d.lastName, hash, stamp).run();
    user = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(d.email).first();
    // Lost a race with a simultaneous signup for the same email: treat as the existing-account case.
    if (!(await verifyPassword(password, user.password_hash))) return responseError("An account already exists for this email. Enter that account's password to continue, or use a different email address.", 409);
    accountCreated = user.created_at === stamp;
  }

  const reference = String(body.reference || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40);
  const keep = c => `${c}=CASE WHEN ?<>'' THEN ? ELSE ${c} END`;
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET ${["first_name","last_name","phone","whatsapp_number","phone_on_whatsapp","location"].map(keep).join(",")},consent_followup=?,data_json=?,updated_at=? WHERE id=?`)
      .bind(d.firstName,d.firstName,d.lastName,d.lastName,d.phone,d.phone,d.whatsappNumber,d.whatsappNumber,d.phoneOnWhatsapp,d.phoneOnWhatsapp,d.location,d.location,d.consentFollowup?1:0,JSON.stringify(d),stamp,user.id),
    env.DB.prepare(LEAD_UPSERT).bind(...leadValues("completed")),
    // lead_id is UNIQUE, so retrying a submission never creates a second order.
    env.DB.prepare("INSERT OR IGNORE INTO orders (id,user_id,lead_id,reference,service,message,status,created_at,updated_at) VALUES (?,?,?,?,?,?,'requested',?,?)")
      .bind(crypto.randomUUID(), user.id, id, reference, d.service, d.message, stamp, stamp)
  ]);
  await syncUserToR2(env, user.id);
  const token = await createSession(env, user.id);
  return withCookie(json({ok:true,id,status:"completed",accountCreated,email:user.email}), sessionCookie(request, token, SESSION_TTL_SECONDS));
}
// Private copy of each customer's record in R2 (users/<id>/profile.json): profile, everything they entered in
// the quote form, and their orders. Never includes the password hash. Keys under users/ are not served by /media.
async function syncUserToR2(env, userId) {
  try {
    const user = await env.DB.prepare("SELECT id,email,first_name,last_name,phone,whatsapp_number,phone_on_whatsapp,location,consent_followup,data_json,created_at,updated_at FROM users WHERE id=?").bind(userId).first();
    if (!user) return;
    const { results = [] } = await env.DB.prepare(`SELECT o.id,o.reference,o.service,o.message,o.status,o.created_at,o.updated_at,o.delivered_at,l.data_json AS form_answers
      FROM orders o LEFT JOIN quote_leads l ON l.id=o.lead_id WHERE o.user_id=? ORDER BY o.created_at`).bind(userId).all();
    const record = { ...user, consent_followup: !!user.consent_followup, data: JSON.parse(user.data_json || "{}"), data_json: undefined,
      orders: results.map(o => ({ ...o, form_answers: JSON.parse(o.form_answers || "{}") })), synced_at: now() };
    await mediaBucket(env).put(`users/${userId}/profile.json`, JSON.stringify(record, null, 2),
      { httpMetadata: { contentType: "application/json", cacheControl: "private, no-store" } });
  } catch (error) { console.error("R2 user sync failed:", error); } // D1 is the source of truth; never fail the request over the copy
}
function publicOrder(o) {
  return { id:o.id, reference:o.reference, service:o.service, message:o.message, status:o.status, createdAt:o.created_at, updatedAt:o.updated_at, deliveredAt:o.delivered_at || null };
}
async function handleAccount(request, env, url) {
  const path = url.pathname, method = request.method;
  if (path === "/api/account/login" && method === "POST") {
    const ipRetry = await rateLimit(env, `login-ip:${await digest(clientIP(request))}`, 20, 900);
    let body; try { body = await request.json(); } catch { return responseError("Invalid JSON."); }
    const email = String(body.email || "").trim().toLowerCase(), password = String(body.password || "");
    const emailRetry = await rateLimit(env, `pw-email:${await digest(email)}`, 10, 900);
    const retry = Math.max(ipRetry, emailRetry);
    if (retry) return new Response(JSON.stringify({ error: "Too many sign-in attempts. Please wait a few minutes and try again." }), { status: 429, headers: { ...JSON_HEADERS, "retry-after": String(retry) } });
    const user = email && password.length <= 200 ? await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first() : null;
    // Hash a dummy value when the account does not exist so response time does not reveal which emails are registered.
    const ok = user ? await verifyPassword(password, user.password_hash) : (await pbkdf2(password.slice(0, 200), new Uint8Array(16), PBKDF2_ITERATIONS), false);
    if (!ok) return responseError("Incorrect email or password.", 401);
    return withCookie(json({ ok: true }), sessionCookie(request, await createSession(env, user.id), SESSION_TTL_SECONDS));
  }
  if (path === "/api/account/logout" && method === "POST") {
    if (request.headers.get("x-apex-account") !== "1") throw new HttpError("Missing request header.", 403);
    const token = readCookie(request, SESSION_COOKIE);
    if (/^[a-f0-9]{64}$/.test(token)) await env.DB.prepare("DELETE FROM user_sessions WHERE token_hash=?").bind(await digest(token)).run();
    return withCookie(json({ ok: true }), sessionCookie(request, "", 0));
  }
  if (path === "/api/account/me" && method === "GET") {
    const user = await currentUser(request, env);
    if (!user) return responseError("Please sign in.", 401);
    const { results = [] } = await env.DB.prepare("SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 200").bind(user.id).all();
    return json({ user: { email: user.email, firstName: user.first_name, lastName: user.last_name }, orders: results.map(publicOrder) });
  }
  return responseError("Not found.", 404);
}
function parseSender(value) {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(String(value || ""));
  return match && match[1].trim() ? { email: match[2].trim(), name: match[1].trim() } : { email: (match ? match[2] : String(value || "")).trim() };
}
// Sends through Cloudflare Email Service when an EMAIL (send_email) binding exists, otherwise through Resend.
// With neither configured, lead capture and the dashboard still work; only the outbound emails are skipped.
async function sendEmail(env, to, subject, html) {
  const from = env.MAIL_FROM || env.RESEND_FROM_EMAIL;
  if (!to || !from) return false;
  if (env.EMAIL) {
    try {
      const sender = parseSender(from);
      await env.EMAIL.send({ to, from: sender.name ? { email: sender.email, name: sender.name } : sender.email, subject, html });
      return true;
    } catch (error) { console.error("Cloudflare Email Service error:", error?.code, error?.message); return false; }
  }
  if (!env.RESEND_API_KEY) return false;
  const res = await fetch("https://api.resend.com/emails", {method:"POST",headers:{"authorization":`Bearer ${env.RESEND_API_KEY}`,"content-type":"application/json"},body:JSON.stringify({from,to:[to],subject,html})});
  if (!res.ok) console.error("Email provider error:",res.status,await res.text());
  return res.ok;
}
function escapeHTML(value) { return String(value || "").replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function processLeadReminders(env) {
  const cutoff = new Date(Date.now()-30*60*1000).toISOString();
  const {results=[]} = await env.DB.prepare("SELECT * FROM quote_leads WHERE status='in_progress' AND updated_at<? AND (email<>'' OR phone<>'')").bind(cutoff).all();
  for (const lead of results) {
    await env.DB.prepare("UPDATE quote_leads SET status='abandoned' WHERE id=? AND status='in_progress'").bind(lead.id).run();
    if (!lead.admin_notified_at && env.LEADS_NOTIFY_EMAIL) {
      const name = `${lead.first_name} ${lead.last_name}`.trim() || "New prospect";
      const sent = await sendEmail(env,env.LEADS_NOTIFY_EMAIL,`ApexSolutions: quote form abandoned — ${name}`,`<p>A prospect left the quote form before submitting.</p><p><b>Name:</b> ${escapeHTML(name)}<br><b>Email:</b> ${escapeHTML(lead.email)}<br><b>Phone:</b> ${escapeHTML(lead.phone)}<br><b>Service:</b> ${escapeHTML(lead.service)}<br><b>Last step:</b> ${escapeHTML(lead.step)}</p><p>Open your admin dashboard to review and follow up.</p>`);
      if (sent) await env.DB.prepare("UPDATE quote_leads SET admin_notified_at=? WHERE id=?").bind(now(),lead.id).run();
    }
  }
  // A customer follow-up is sent only when they explicitly opted in on the quote form.
  const followCutoff = new Date(Date.now()-60*60*1000).toISOString();
  const {results: opted=[]} = await env.DB.prepare("SELECT * FROM quote_leads WHERE status='abandoned' AND consent_followup=1 AND email<>'' AND followup_sent_at IS NULL AND updated_at<?").bind(followCutoff).all();
  for (const lead of opted) {
    const name = escapeHTML(lead.first_name || "there");
    const sent = await sendEmail(env,lead.email,"Would you still like a quote from ApexSolutions?",`<p>Hello ${name},</p><p>You recently started a quote request with ApexSolutions but didn't finish it. If you'd still like us to help, you can return to our website and complete the Get Quote form.</p><p>If you've changed your mind, no action is needed.</p><p>ApexSolutions</p>`);
    if (sent) await env.DB.prepare("UPDATE quote_leads SET followup_sent_at=? WHERE id=?").bind(now(),lead.id).run();
  }
}

async function rateLimit(env, key, limit, windowSeconds) {
  const stamp = Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds;
  const expires = new Date((stamp + windowSeconds) * 1000).toISOString();
  await env.DB.prepare(`INSERT INTO rate_limits (bucket_key, window_start, hits, expires_at) VALUES (?, ?, 1, ?)
    ON CONFLICT(bucket_key) DO UPDATE SET window_start=excluded.window_start,
    hits=CASE WHEN rate_limits.window_start=excluded.window_start THEN rate_limits.hits+1 ELSE 1 END,
    expires_at=excluded.expires_at`).bind(key, stamp, expires).run();
  const row = await env.DB.prepare("SELECT hits FROM rate_limits WHERE bucket_key=?").bind(key).first();
  if (Number(row?.hits || 0) > limit) return Math.max(1, Math.ceil((stamp + windowSeconds) - Date.now() / 1000));
  return 0;
}
function clientIP(request) { return request.headers.get("CF-Connecting-IP") || "unknown"; }
function safeSlug(s) { return String(s || "").replace(/[^a-zA-Z0-9_-]/g, ""); }
function htmlEscape(s) { return String(s || "").replace(/[&<>\"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function htmlAsset(path, env, request) {
  const response = await serveAsset(new Request(new URL(path, request.url), request), env);
  return response;
}
// The admin dashboard lives on its own subdomain (e.g. admin.apexsolutions.co.ke) while the
// public site keeps the root domain. Both are added as Custom Domains on this same Worker
// (see wrangler.jsonc "routes"), so one deployment serves both hostnames.
const ADMIN_HOST_DEFAULT = "admin.apexsolutions.co.ke";
const courseDeps = { json, HttpError, now, mediaBucket, assetURL, randomToken, readSite, rateLimit, clientIP, digest, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, MEDIA_CACHE_CONTROL };
async function handle(request, env) {
  const url = new URL(request.url), path = url.pathname;
  const adminHost = String(env.ADMIN_HOST || ADMIN_HOST_DEFAULT).toLowerCase();
  const isAdminHost = url.hostname.toLowerCase() === adminHost;
  // Local development only: when ACCESS_DEV_EMAIL is set (it lives in .dev.vars, never in production) and the
  // request is on localhost, the admin area is reachable at /admin on that same host. Run it with "npm run dev".
  const isDevLocal = !!env.ACCESS_DEV_EMAIL && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname.toLowerCase());
  try {
    if (path === "/api/leads/save" && request.method === "POST" || path === "/api/leads/complete" && request.method === "POST") {
      const raw = await request.clone().text(); let leadId = "unknown";
      try { leadId = String(JSON.parse(raw).id || "unknown"); } catch {}
      const ipHash = await digest(clientIP(request));
      const ipRetry = await rateLimit(env, `lead-ip:${ipHash}`, 60, 600);
      const idRetry = await rateLimit(env, `lead-id:${await digest(leadId)}`, 60, 600);
      const retry = Math.max(ipRetry, idRetry);
      if (retry) return new Response(JSON.stringify({ error: "Too many quote form requests. Please wait and try again." }), { status: 429, headers: { ...JSON_HEADERS, "retry-after": String(retry) } });
      return await saveLead(request,env,path === "/api/leads/complete");
    }

    if (path.startsWith("/api/account/")) {
      if (isAdminHost) return responseError("Not found.", 404);
      return await handleAccount(request, env, url);
    }

    // ---- Admin API: everything under /api/admin/ needs a verified Cloudflare Access sign-in,
    // and only exists on the admin subdomain — it 404s on the public site's hostname. ----
    if (path.startsWith("/api/admin/")) {
      if (!isAdminHost && !isDevLocal) return responseError("Not found.", 404);
      if (path.startsWith("/api/admin/auth/")) return await handleAdminAuth(request, env, path, { sendEmail, rateLimit, ip: clientIP(request) });
      const admin = await requireAdmin(request, env);
      if (path === "/api/admin/me" && request.method === "GET") return json({ email: admin.email });
      if (path === "/api/admin/site" && request.method === "GET") return json(await readSite(env));
      if (path.startsWith("/api/admin/site/") && ["PUT", "DELETE"].includes(request.method)) {
        const key = decodeURIComponent(path.slice("/api/admin/site/".length));
        if (!SITE_KEYS.includes(key)) return responseError("Unknown content type.", 404);
        if (request.method === "DELETE") { await env.DB.prepare("DELETE FROM site_content WHERE key=?").bind(key).run(); return json({ ok: true }); }
        let body; try { body = await request.json(); } catch { return responseError("Invalid JSON."); }
        const value = cleanSiteValue(key, body?.value);
        const encoded = JSON.stringify(value);
        if (encoded.length > 400000) return responseError("That is too much content to save at once.");
        await env.DB.prepare("INSERT INTO site_content (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(key, encoded, now()).run();
        if (key === "courses") await purgeRemovedCourses(env, value.map(c => c.id)); // lessons and files of deleted courses
        return json({ ok: true, value });
      }
      if (path === "/api/admin/uploads/video" && request.method === "PUT") return await uploadVideo(request, env, url);
      if (path === "/api/admin/course-media" || path.startsWith("/api/admin/course-content/")) {
        const handled = await handleCourseAdmin(request, env, path, url, courseDeps);
        if (handled) return handled;
        return responseError("Not found.", 404);
      }
      if (path === "/api/admin/receipts" || path.startsWith("/api/admin/receipts/")) {
        const handled = await handleReceipts(request, env, path, admin);
        if (handled) return handled;
        return responseError("Not found.", 404);
      }
      if (path === "/api/admin/leads" && request.method === "GET") {
        const {results=[]} = await env.DB.prepare("SELECT l.*, o.status AS order_status, o.delivered_at AS order_delivered_at FROM quote_leads l LEFT JOIN orders o ON o.lead_id=l.id ORDER BY l.updated_at DESC LIMIT 500").all();
        return json(results.map(r=>({...r,data:JSON.parse(r.data_json||"{}"),data_json:undefined,consent_followup:!!r.consent_followup})));
      }
      if (path.startsWith("/api/admin/leads/") && request.method === "PATCH") {
        const id=decodeURIComponent(path.slice("/api/admin/leads/".length)); let body; try{body=await request.json()}catch{return responseError("Invalid JSON.")}
        const status=String(body.status||"");
        if(status && !["new","in_progress","abandoned","completed","contacted","converted","not_interested"].includes(status)) return responseError("Invalid lead status.");
        await env.DB.prepare("UPDATE quote_leads SET status=COALESCE(?,status),notes=COALESCE(?,notes),follow_up_at=COALESCE(?,follow_up_at),updated_at=? WHERE id=?")
          .bind(status||null,body.notes===undefined?null:String(body.notes).slice(0,4000),body.followUpAt===undefined?null:body.followUpAt,now(),id).run();
        if (body.orderStatus !== undefined) {
          if (!ORDER_STATUSES.includes(body.orderStatus)) return responseError("Invalid order status.");
          const stamp = now();
          await env.DB.prepare("UPDATE orders SET status=?,updated_at=?,delivered_at=CASE WHEN ?='delivered' THEN COALESCE(delivered_at,?) ELSE NULL END WHERE lead_id=?")
            .bind(body.orderStatus,stamp,body.orderStatus,stamp,id).run();
          const owner = await env.DB.prepare("SELECT user_id FROM orders WHERE lead_id=?").bind(id).first();
          if (owner) await syncUserToR2(env, owner.user_id);
        }
        return json({ok:true});
      }
      if (path === "/api/admin/projects" && request.method === "POST" || path.startsWith("/api/admin/projects/") && request.method === "PUT") {
        const form = await request.formData();
        const title = String(form.get("title") || "").trim(), description = String(form.get("description") || "").trim();
        if (!title || !description) throw new HttpError("Project title and description are required.");
        const editing = request.method === "PUT";
        const submittedId = String(form.get("projectId") || "");
        const id = editing ? decodeURIComponent(path.slice("/api/admin/projects/".length)) : (submittedId || crypto.randomUUID());
        if (!/^[a-zA-Z0-9_-]{12,80}$/.test(id)) throw new HttpError("Invalid project reference.");
        const old = editing ? await getProject(env,id) : null;
        if (editing && !old) return responseError("Project not found.",404);
        const slug = old?.slug || `${slugify(title)}-${Date.now().toString(36)}`;
        // ---- Case-study sections: heading + caption + screenshots or one video, in the order sent ----
        let rawSections;
        try { rawSections = JSON.parse(String(form.get("sections") || "[]")); } catch { throw new HttpError("Invalid sections data."); }
        if (!Array.isArray(rawSections) || rawSections.length > 20) throw new HttpError("A project can have up to 20 sections.");
        const prefix = projectMediaPrefix(id);
        const oldUrls = new Set([...(old ? mediaKeys(old).map(assetURL) : [])]);
        const sections = [], seen = new Set();
        const IMG_EXT = { "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif" };
        for (const raw of rawSections) {
          const sid = String(raw?.id || "");
          if (!/^[a-zA-Z0-9_-]{1,40}$/.test(sid) || seen.has(sid)) throw new HttpError("Invalid section.");
          seen.add(sid);
          const type = raw.type === "video" ? "video" : "image";
          const heading = String(raw.heading || "").trim().slice(0, 120), caption = String(raw.caption || "").trim().slice(0, 400);
          const kept = (Array.isArray(raw.media) ? raw.media : []).filter(u => typeof u === "string" && oldUrls.has(u) && (urlToMediaKey(u) || "").startsWith(prefix));
          let media = [];
          if (type === "video") {
            const vkey = String(form.get("secVideoKey_" + sid) || "");
            if (vkey) {
              if (!vkey.startsWith(prefix) || !/^projects\/[a-zA-Z0-9_-]{12,80}\/[a-f0-9]{24}\.(mp4|webm)$/.test(vkey)) throw new HttpError("Invalid uploaded video reference.");
              media = [assetURL(vkey)];
            } else media = kept.slice(0, 1);
          } else {
            const files = form.getAll("sec_" + sid).filter(x => x instanceof File && x.size > 0);
            if (kept.length + files.length > 8) throw new HttpError(`"${heading || "Section"}": maximum 8 screenshots per section.`);
            media = [...kept];
            for (const file of files) {
              if (!IMG_EXT[file.type]) throw new HttpError("Screenshots must be JPG, PNG, WebP or GIF files.");
              if (file.size > MAX_IMAGE_BYTES) throw new HttpError("Each image must be 8 MB or smaller.");
              const key = `${prefix}${randomToken(12)}.${IMG_EXT[file.type]}`;
              await mediaBucket(env).put(key, file, { httpMetadata: { contentType: file.type, cacheControl: MEDIA_CACHE_CONTROL } });
              media.push(assetURL(key));
            }
          }
          if (!heading && !caption && !media.length) continue; // ignore empty sections
          sections.push({ id: sid, heading, caption, type, media });
        }
        // Delete from R2 anything that was in the old project but is no longer used.
        const used = new Set(sections.flatMap(x => x.media));
        const stale = [...oldUrls].filter(u => !used.has(u));
        if (stale.length) await removeMedia(env, { id }, stale);
        const images = sections.filter(x => x.type === "image").flatMap(x => x.media);
        const video = sections.find(x => x.type === "video" && x.media.length)?.media[0] || "";
        const testimonial = String(form.get("testimonial") || "").trim();
        const testimonials = testimonial ? [{quote:testimonial,name:String(form.get("testimonialBy")||""),role:String(form.get("testimonialRole")||"")}] : [];
        const project = { id,slug,title,category:String(form.get("category")||"Web"),client:String(form.get("client")||""),eyebrow:String(form.get("eyebrow")||"").trim().slice(0,80),
          description,challenge:String(form.get("challenge")||""),solution:String(form.get("solution")||""),link:String(form.get("link")||""),
          featured:form.get("featured")==="true" || form.get("featured")==="on",homeImages:[],serviceImages:[],otherImages:[],images,
          video,testimonials,sections,createdAt:old?.createdAt||now() };
        const values = toRow(project), placeholders = values.map(()=>"?").join(",");
        if (editing) {
          await env.DB.prepare(`UPDATE projects SET slug=?,title=?,category=?,client=?,description=?,challenge=?,solution=?,link=?,featured=?,home_images='[]',service_images='[]',other_images='[]',images=?,video=?,testimonials=?,sections=?,eyebrow=? WHERE id=?`)
            .bind(project.slug,project.title,project.category,project.client,project.description,project.challenge,project.solution,project.link,project.featured?1:0,
              JSON.stringify(images),video,JSON.stringify(testimonials),JSON.stringify(sections),project.eyebrow,id).run();
        } else {
          await env.DB.prepare(`INSERT INTO projects (${columns}) VALUES (${placeholders})`).bind(...values).run();
        }
        return json(project,editing?200:201);
      }
      if (path.startsWith("/api/admin/projects/") && request.method === "DELETE") {
        const id = decodeURIComponent(path.slice("/api/admin/projects/".length)), p = await getProject(env,id);
        if (!p) return responseError("Project not found.",404);
        await env.DB.prepare("DELETE FROM projects WHERE id=?").bind(id).run();
        await removeMedia(env,p);
        return json({ok:true});
      }
      return responseError("Not found.", 404);
    }

    // ---- Public project API (read-only) ----
    if (path === "/api/site" && request.method === "GET") return json(await readSite(env));
    if (path === "/api/projects" && request.method === "GET") return json(await listProjects(env));
    if (path.startsWith("/api/projects/") && request.method === "GET") {
      const p = await getProject(env, decodeURIComponent(path.slice("/api/projects/".length)));
      return p ? json(p) : responseError("Project not found.",404);
    }
    if (path.startsWith("/api/projects") && !["GET","HEAD"].includes(request.method)) return responseError("Method not allowed. Projects are managed from /admin.", 405);
    if (path === "/robots.txt" && request.method === "GET") {
      if (isAdminHost) return new Response(`User-agent: *\nDisallow: /\n`, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
      // Non-canonical hosts (e.g. *.workers.dev) must not be indexed as duplicates of the real site.
      if (!isCanonicalHost(url, siteOrigin(env)) && !isDevLocal) return new Response(`User-agent: *\nDisallow: /\n`, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
      return new Response(robotsTxt(siteOrigin(env)), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
    }
    if (path === "/sitemap.xml" && request.method === "GET") {
      const { results = [] } = await env.DB.prepare("SELECT slug, created_at FROM projects ORDER BY featured DESC, created_at DESC").all();
      return new Response(sitemapXml(siteOrigin(env), results), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" } });
    }
    if (path.startsWith("/project/") && request.method === "GET") {
      const slug = decodeURIComponent(path.slice("/project/".length));
      const project = await getProject(env, slug);
      if (!project) return new Response("Project not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
      const response = await htmlAsset("/project.html", env, request);
      if (!response.ok) return response;
      let html = await response.text();
      const canonical = `${siteOrigin(env)}/project/${encodeURIComponent(project.slug)}`;
      const description = (project.description || `ApexSolutions project case study: ${project.title}`).slice(0, 300);
      const image = project.images?.[0] ? `${siteOrigin(env)}${project.images[0]}` : `${siteOrigin(env)}/og-image.png`;
      const metadata = `<title>${htmlEscape(project.title)} · ApexSolutions</title><meta name="description" content="${htmlEscape(description)}"><link rel="canonical" href="${htmlEscape(canonical)}"><meta property="og:title" content="${htmlEscape(project.title)} · ApexSolutions"><meta property="og:description" content="${htmlEscape(description)}"><meta property="og:url" content="${htmlEscape(canonical)}"><meta property="og:image" content="${htmlEscape(image)}">`;
      const projectLd = `<script type="application/ld+json">${JSON.stringify(projectSchema(siteOrigin(env), project, canonical)).replace(/</g, "\\u003c")}</script><meta name="robots" content="index,follow,max-image-preview:large">`;
      html = html.replace(/<title>[^<]*<\/title>/, "").replace("</head>", `${metadata}${projectLd}</head>`);
      // Crawler-readable heading and summary (the page script replaces this once the project data loads).
      html = html.replace("<p>Loading project…</p>", () => `<h1>${htmlEscape(project.title)}</h1><p>${htmlEscape(description)}</p><p><a href="/services">ApexSolutions services</a> · <a href="/">Home</a></p>`);
      const projectHeaders = { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" };
      if (!isCanonicalHost(url, siteOrigin(env))) projectHeaders["x-robots-tag"] = "noindex, nofollow";
      return new Response(html, { status: 200, headers: projectHeaders });
    }
    if (path === "/quote") {
      const params = new URLSearchParams();
      for (const k of ["service","name","email","location","message"]) if (url.searchParams.has(k)) params.set(k,url.searchParams.get(k));
      return Response.redirect(`${url.origin}/#book${params.size?"?"+params.toString():""}`,302);
    }
    if (path.startsWith("/media/") && (request.method === "GET" || request.method === "HEAD")) {
      let key; try { key = decodeURIComponent(path.slice(7)); } catch { return new Response("Not found", { status: 404 }); }
      if (!MEDIA_KEY_RE.test(key)) return new Response("Not found", { status: 404 });
      return await serveMedia(request, env, key);
    }
    // Admin-only live preview of the public site with the click-to-edit script injected (Site text editor).
    if ((isAdminHost || isDevLocal) && path === "/site-preview" && request.method === "GET") {
      await requireAdmin(request, env);
      return renderSitePage(request, env, url, { edit: true });
    }
    if ((isAdminHost || isDevLocal) && path === "/project-preview" && request.method === "GET") {
      await requireAdmin(request, env);
      return htmlAsset("/project.html", env, request);
    }
    // Static files the preview needs on the admin hostname.
    if ((isAdminHost || isDevLocal) && request.method === "GET" && (["/site-content.js", "/site-editor.js", "/site-defaults.json", "/dynamic-projects.js", "/og-image.png"].includes(path) || path.startsWith("/videos/"))) {
      return serveAsset(request, env);
    }
    // The admin dashboard is reachable at the admin subdomain's root ("/"), and also at
    // /admin, /admin.html or /admin/ there for anyone who types or bookmarks the old path.
    if ((isAdminHost && (path === "/" || path === "/admin" || path === "/admin.html" || path === "/admin/")) || (isDevLocal && (path === "/admin" || path === "/admin.html" || path === "/admin/"))) {
      if (!(await adminIdentity(request, env))) return loginPage();
      const response = await serveAsset(new Request(new URL("/admin.html",url),request),env);
      const out = new Response(response.body,response);
      out.headers.set("x-robots-tag","noindex, nofollow");
      out.headers.set("cache-control","no-store");
      return out;
    }
    // On the public site's hostname, old /admin links are sent to the admin subdomain instead of 404ing.
    if (!isAdminHost && !isDevLocal && (path === "/admin" || path === "/admin.html" || path === "/admin/")) {
      return Response.redirect(`https://${adminHost}/`, 302);
    }
    // Nothing else exists on the admin subdomain beyond what was handled above
    // (its admin API, the public read-only project API, and R2 media for thumbnails).
    if (isAdminHost) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex, nofollow" } });
    // SEO landing pages (server-rendered HTML so search engines and AI crawlers can read them) and llms.txt.
    if ((request.method === "GET" || request.method === "HEAD") && (path === "/llms.txt" || path === "/services" || path === "/services/" || path.startsWith("/services/"))) {
      const origin = siteOrigin(env);
      const { services, projects } = await seoData(env, url, request);
      const htmlHeaders = { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" };
      if (!isCanonicalHost(url, origin)) htmlHeaders["x-robots-tag"] = "noindex, nofollow";
      if (path === "/llms.txt") return new Response(llmsTxt(origin, services, projects), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
      if (path === "/services" || path === "/services/") return new Response(renderServicesHub(origin, services), { headers: htmlHeaders });
      const page = findServicePage(decodeURIComponent(path.slice("/services/".length)).replace(/\/+$/, ""));
      if (!page) return new Response("Page not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" } });
      return new Response(renderServicePage(origin, page, services, projects), { headers: htmlHeaders });
    }
    if (path.startsWith("/api/course/")) {
      const handled = await handleCoursePublic(request, env, path, courseDeps);
      if (handled) return handled;
      return responseError("Not found.", 404);
    }
    // The lesson page. One static page; it reads the course id from the address (/learn/<id>) and loads /api/course/<id>.
    if (path.startsWith("/learn/") && request.method === "GET") {
      const response = await serveAsset(new Request(new URL("/learn.html", url), request), env);
      const out = new Response(response.body, response);
      out.headers.set("cache-control", "no-cache");
      return out;
    }
    if (path === "/learn" && request.method === "GET") return Response.redirect(`${url.origin}/#elearning`, 302);
    if ((path === "/account" || path === "/account/") && request.method === "GET") {
      const response = await serveAsset(new Request(new URL("/account.html",url),request),env);
      const out = new Response(response.body,response);
      out.headers.set("cache-control","no-store");
      out.headers.set("x-robots-tag","noindex, nofollow");
      return out;
    }
    if (path === "/" && request.method === "GET") return renderSitePage(request, env, url);
    return serveAsset(request,env);
  } catch (error) {
    if (error instanceof HttpError) return responseError(error.message, error.status);
    const referenceId = randomToken(6);
    console.error(`Worker request failed [${referenceId}]:`, error);
    return json({ error: "Something went wrong. Please try again.", referenceId }, 500);
  }
}
export default { fetch: handle, scheduled: async (_event, env, ctx) => { ctx.waitUntil(Promise.all([processLeadReminders(env), env.DB.prepare("DELETE FROM rate_limits WHERE expires_at <= ?").bind(now()).run(), env.DB.prepare("DELETE FROM user_sessions WHERE expires_at <= ?").bind(now()).run(), env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").bind(now()).run(), env.DB.prepare("DELETE FROM admin_challenges WHERE expires_at <= ?").bind(now()).run()])); } };
