// ---------------------------------------------------------------------------
// Course lessons: the text, image, video and quiz blocks inside each lecture.
//
// Where things live
//   D1 table course_content   one row per course: { lectures: { <lectureId>: { blocks: [...] } } }
//   R2 courses/<courseId>/    uploaded images and videos (served by the public /media route)
//   D1 site_content "courses" the course details (title, cover, curriculum). A lecture is [title, minutes, lectureId].
//
// Admin API (admin hostname only, same sign-in as the rest of the admin):
//   GET/PUT /api/admin/course-content/<courseId>     read / save all lesson blocks for a course
//   PUT     /api/admin/course-media?course=<id>      upload one image or video into R2
// Public API (the website):
//   GET  /api/course/<courseId>                      curriculum + lesson blocks (quiz answers are NOT included)
//   POST /api/course/<courseId>/quiz                 grades one quiz on the server and returns the result
// A course is only readable on the public API when "Open lessons on the website" is switched on for it.
// ---------------------------------------------------------------------------

export const COURSE_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const LECTURE_ID_RE = /^[a-z0-9]{4,24}$/;
const MAX_BLOCKS = 120;
const MAX_LECTURES = 400;
const MAX_CONTENT_BYTES = 1000000; // D1 rows must stay under 2 MB; this leaves room

const txt = (v, max) => String(v ?? "").replace(/\u0000/g, "").replace(/\r\n?/g, "\n").trim().slice(0, max);
const rid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(x => (x % 36).toString(36)).join("");

// "https://youtu.be/ID", "youtube.com/watch?v=ID", "youtube.com/embed/ID", "vimeo.com/123456" -> { provider, ref, url }
export function parseVideoUrl(input) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  let u;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  let id = "";
  if (host === "youtu.be") id = u.pathname.split("/")[1] || "";
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v") || (/^\/(embed|shorts|live)\/([^/?]+)/.exec(u.pathname) || [])[2] || "";
  }
  if (/^[A-Za-z0-9_-]{11}$/.test(id)) return { provider: "youtube", ref: id, url: `https://www.youtube.com/watch?v=${id}` };
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = /(?:^|\/)(\d{5,12})(?:$|\/)/.exec(u.pathname);
    if (m) return { provider: "vimeo", ref: m[1], url: `https://vimeo.com/${m[1]}` };
  }
  return null;
}

// Only files uploaded for THIS course may be used, so a lesson cannot point at another course's media or at a random URL.
function ownMedia(src, courseId) {
  const s = String(src || "");
  const m = /^\/media\/courses\/([a-z0-9-]+)\/[a-zA-Z0-9._-]+$/.exec(s);
  return m && m[1] === courseId ? s : "";
}
export const isCourseCover = ownMedia;

function cleanBlock(b, courseId, HttpError) {
  const type = b?.type;
  const bid = LECTURE_ID_RE.test(String(b?.bid || "")) ? b.bid : rid();
  if (type === "heading") {
    const text = txt(b.text, 200);
    return text ? { type, bid, text } : null;
  }
  if (type === "text") {
    const text = txt(b.text, 20000);
    return text ? { type, bid, text } : null;
  }
  if (type === "image") {
    const src = ownMedia(b.src, courseId);
    return src ? { type, bid, src, alt: txt(b.alt, 200), caption: txt(b.caption, 300) } : null;
  }
  if (type === "video") {
    const title = txt(b.title, 200), caption = txt(b.caption, 300);
    if (b.provider === "file") {
      const src = ownMedia(b.src, courseId);
      return src ? { type, bid, provider: "file", src, title, caption } : null;
    }
    const v = parseVideoUrl(b.url);
    if (!v) {
      if (!String(b.url || "").trim()) return null;
      throw new HttpError("A video link must be a YouTube or Vimeo link, for example https://youtu.be/abc123def45.");
    }
    return { type, bid, provider: v.provider, ref: v.ref, url: v.url, title, caption };
  }
  if (type === "quiz") {
    const questions = [];
    for (const [i, q] of (Array.isArray(b.questions) ? b.questions : []).slice(0, 40).entries()) {
      const text = txt(q?.q, 500);
      const original = (Array.isArray(q?.options) ? q.options : []).slice(0, 8);
      const options = [], remap = new Map();
      original.forEach((o, idx) => { const t = txt(o, 300); if (t) { remap.set(idx, options.length); options.push(t); } });
      if (!text && !options.length) continue; // a completely empty question is just dropped
      const correct = [...new Set((Array.isArray(q?.correct) ? q.correct : []).map(n => remap.get(Number(n))).filter(n => n !== undefined))].sort((a, c) => a - c);
      if (!text) throw new HttpError(`Quiz question ${i + 1} has no question text.`);
      if (options.length < 2) throw new HttpError(`Quiz question ${i + 1} needs at least two answers.`);
      if (!correct.length) throw new HttpError(`Quiz question ${i + 1} needs a correct answer ticked.`);
      questions.push({ q: text, options, correct, explain: txt(q?.explain, 1000) });
    }
    if (!questions.length) return null;
    const pass = Math.round(Number(b.passMark));
    return { type, bid, title: txt(b.title, 150), passMark: pass >= 0 && pass <= 100 ? pass : 70, questions };
  }
  return null;
}

export function cleanCourseContent(input, courseId, HttpError) {
  const lectures = {};
  for (const [lid, lec] of Object.entries(input?.lectures && typeof input.lectures === "object" ? input.lectures : {}).slice(0, MAX_LECTURES)) {
    if (!LECTURE_ID_RE.test(lid)) continue;
    const blocks = (Array.isArray(lec?.blocks) ? lec.blocks : []).slice(0, MAX_BLOCKS).map(b => cleanBlock(b, courseId, HttpError)).filter(Boolean);
    lectures[lid] = { blocks };
  }
  return { lectures };
}

async function readContent(env, courseId) {
  const row = await env.DB.prepare("SELECT data FROM course_content WHERE course_id=?").bind(courseId).first();
  if (!row) return { lectures: {} };
  try { const d = JSON.parse(row.data); return d && d.lectures ? d : { lectures: {} }; } catch { return { lectures: {} }; }
}

// Removes lessons and uploaded files of courses that no longer exist (called after the course list is saved).
export async function purgeRemovedCourses(env, keptIds) {
  const kept = new Set(keptIds);
  try {
    const { results = [] } = await env.DB.prepare("SELECT course_id FROM course_content").all();
    for (const r of results) if (!kept.has(r.course_id)) await env.DB.prepare("DELETE FROM course_content WHERE course_id=?").bind(r.course_id).run();
    if (!env.MEDIA) return;
    const top = await env.MEDIA.list({ prefix: "courses/", delimiter: "/" });
    for (const prefix of top.delimitedPrefixes || []) {
      const id = prefix.slice("courses/".length).replace(/\/$/, "");
      if (kept.has(id)) continue;
      let cursor;
      do {
        const page = await env.MEDIA.list({ prefix, cursor });
        if (page.objects.length) await env.MEDIA.delete(page.objects.map(o => o.key));
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
    }
  } catch (error) { console.error("Could not clean up removed courses:", error?.message || error); }
}

// ----- admin ---------------------------------------------------------------
export async function handleCourseAdmin(request, env, path, url, d) {
  const { json, HttpError, now, mediaBucket, assetURL, randomToken, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, MEDIA_CACHE_CONTROL } = d;

  if (path === "/api/admin/course-media" && request.method === "PUT") {
    const courseId = url.searchParams.get("course") || "";
    if (!COURSE_ID_RE.test(courseId)) throw new HttpError("Save the course title first, then upload.");
    const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm" })[type];
    if (!ext) throw new HttpError("Only JPG, PNG, WebP, GIF, MP4 and WebM files are accepted.");
    const isVideo = type.startsWith("video/"), limit = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    const size = Number(request.headers.get("content-length"));
    if (!Number.isInteger(size) || size < 1) throw new HttpError("The upload must include a Content-Length.", 411);
    if (size > limit) throw new HttpError(`${isVideo ? "The video" : "Each image"} must be ${limit / 1048576} MB or smaller.`, 413);
    if (!request.body) throw new HttpError("No file was received.");
    const key = `courses/${courseId}/${randomToken(12)}.${ext}`;
    const stored = await mediaBucket(env).put(key, request.body, { httpMetadata: { contentType: type, cacheControl: MEDIA_CACHE_CONTROL } });
    if (stored.size > limit) { await mediaBucket(env).delete(key); throw new HttpError(`${isVideo ? "The video" : "Each image"} must be ${limit / 1048576} MB or smaller.`, 413); }
    return json({ key, mediaUrl: assetURL(key) });
  }

  const m = /^\/api\/admin\/course-content\/([^/]+)$/.exec(path);
  if (!m) return null;
  const courseId = decodeURIComponent(m[1]);
  if (!COURSE_ID_RE.test(courseId)) throw new HttpError("Invalid course reference.");
  if (request.method === "GET") return json(await readContent(env, courseId));
  if (request.method === "PUT") {
    let body; try { body = await request.json(); } catch { throw new HttpError("Invalid JSON."); }
    const clean = cleanCourseContent(body, courseId, HttpError);
    const encoded = JSON.stringify(clean);
    if (encoded.length > MAX_CONTENT_BYTES) throw new HttpError("This course has too much lesson content to save at once. Split it into more than one course or shorten some text.");
    await env.DB.prepare("INSERT INTO course_content (course_id,data,updated_at) VALUES (?,?,?) ON CONFLICT(course_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at")
      .bind(courseId, encoded, now()).run();
    return json({ ok: true, content: clean });
  }
  throw new HttpError("Method not allowed.", 405);
}

// ----- public --------------------------------------------------------------
const hasAnswers = (q) => q.correct.length > 1;

export async function handleCoursePublic(request, env, path, d) {
  const { json, HttpError, readSite, rateLimit, clientIP, digest } = d;
  const m = /^\/api\/course\/([^/]+)(\/quiz)?$/.exec(path);
  if (!m) return null;
  const courseId = decodeURIComponent(m[1]);
  if (!COURSE_ID_RE.test(courseId)) throw new HttpError("Course not found.", 404);
  const site = await readSite(env);
  const course = (Array.isArray(site.courses) ? site.courses : []).find(c => c.id === courseId);
  if (!course || course.open !== true) throw new HttpError("This course is not open yet.", 404);
  const content = await readContent(env, courseId);

  if (!m[2] && request.method === "GET") {
    const sections = (course.sections || []).map(sec => ({
      title: sec[0],
      lectures: (sec[1] || []).map(l => ({
        id: l[2] || "", title: l[0], minutes: l[1],
        blocks: ((content.lectures[l[2]] || {}).blocks || []).map(b => b.type !== "quiz" ? b : {
          type: "quiz", bid: b.bid, title: b.title, passMark: b.passMark,
          questions: b.questions.map(q => ({ q: q.q, options: q.options, multi: hasAnswers(q) }))
        })
      }))
    }));
    return json({ id: course.id, title: course.title, cat: course.cat, level: course.level, sub: course.sub, cover: course.cover || "", sections });
  }

  if (m[2] && request.method === "POST") {
    if (await rateLimit(env, `quiz:${await digest(clientIP(request))}`, 120, 600)) throw new HttpError("Too many quiz attempts. Please wait a few minutes.", 429);
    let body; try { body = await request.json(); } catch { throw new HttpError("Invalid JSON."); }
    const block = ((content.lectures[String(body?.lecture || "")] || {}).blocks || []).find(b => b.type === "quiz" && b.bid === body?.block);
    if (!block) throw new HttpError("Quiz not found.", 404);
    const answers = Array.isArray(body.answers) ? body.answers : [];
    const results = block.questions.map((q, i) => {
      const given = [...new Set((Array.isArray(answers[i]) ? answers[i] : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < q.options.length))].sort((a, b) => a - b);
      return { correct: given.length === q.correct.length && given.every((n, k) => n === q.correct[k]), answer: q.correct, explain: q.explain };
    });
    const right = results.filter(r => r.correct).length, percent = Math.round(right / results.length * 100);
    return json({ total: results.length, right, percent, passMark: block.passMark, passed: percent >= block.passMark, results });
  }
  throw new HttpError("Method not allowed.", 405);
}
