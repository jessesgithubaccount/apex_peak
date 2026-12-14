// Admin sign-in: password, then a 6-digit code sent by email or SMS.
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha = async v => hex(await crypto.subtle.digest("SHA-256", enc.encode(v)));
const rand = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const later = s => new Date(Date.now() + s * 1000).toISOString();
const COOKIE = "apx_admin", SESSION_SECONDS = 12 * 3600, CODE_SECONDS = 600;

const reply = (data, status = 200, cookie) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) } });
const cookieFor = (request, value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
const readToken = request => (request.headers.get("cookie") || "").match(/(?:^|;\s*)apx_admin=([a-f0-9]{64})/)?.[1];

// ADMIN_PASSWORD_HASH format: saltHex:hashHex (create it with scripts/hash-password.mjs)
async function passwordOk(password, stored) {
  const [salt, hash] = String(stored).split(":");
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 100000, salt: Uint8Array.from(salt.match(/../g), h => parseInt(h, 16)) }, key, 256);
  return same(hex(bits), hash || "");
}

async function sendSms(env, message) {
  if (!env.AT_API_KEY || !env.AT_USERNAME || !env.ADMIN_PHONE) return false;
  const host = env.AT_USERNAME === "sandbox" ? "api.sandbox.africastalking.com" : "api.africastalking.com";
  const res = await fetch(`https://${host}/version1/messaging`, { method: "POST", headers: { apiKey: env.AT_API_KEY, accept: "application/json" }, body: new URLSearchParams({ username: env.AT_USERNAME, to: env.ADMIN_PHONE, message }) });
  const data = await res.json().catch(() => null);
  const ok = data?.SMSMessageData?.Recipients?.[0]?.status === "Success";
  if (!ok) console.error("SMS failed:", res.status, JSON.stringify(data));
  return ok;
}

export async function adminSession(request, env) {
  const token = readToken(request);
  if (!token) return null;
  const row = await env.DB.prepare("SELECT 1 FROM admin_sessions WHERE token_hash=? AND expires_at>?").bind(await sha(token), new Date().toISOString()).first();
  return row ? { email: env.ADMIN_EMAIL || "admin" } : null;
}

export async function handleAdminAuth(request, env, path, { sendEmail, rateLimit, ip }) {
  if (request.method !== "POST" || request.headers.get("x-apex-admin") !== "1") return reply({ error: "Not allowed." }, 403);
  if (path.endsWith("/logout")) {
    const token = readToken(request);
    if (token) await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash=?").bind(await sha(token)).run();
    return reply({ ok: true }, 200, cookieFor(request, "", 0));
  }
  if (await rateLimit(env, `admin-ip:${await sha(ip)}`, 10, 900) || await rateLimit(env, "admin-all", 60, 900)) return reply({ error: "Too many attempts. Wait 15 minutes." }, 429);
  const body = await request.json().catch(() => ({}));

  if (path.endsWith("/start")) {
    if (!env.ADMIN_PASSWORD_HASH) return reply({ error: "Admin password is not set up yet." }, 503);
    const password = String(body.password || "");
    if (!password || password.length > 200 || !(await passwordOk(password, env.ADMIN_PASSWORD_HASH))) return reply({ error: "Wrong password." }, 401);
    const id = rand();
    // Rejection sampling keeps every 6-digit code equally likely.
    let n; do { n = crypto.getRandomValues(new Uint32Array(1))[0]; } while (n >= 4294000000);
    const code = String(n % 1000000).padStart(6, "0");
    await env.DB.prepare("DELETE FROM admin_challenges").run(); // only the newest code works
    await env.DB.prepare("INSERT INTO admin_challenges (id_hash,code_hash,expires_at) VALUES (?,?,?)").bind(await sha(id), await sha(id + code), later(CODE_SECONDS)).run();
    const text = `Your ApexSolutions admin code is ${code}. It expires in 10 minutes.`;
    const sent = body.channel === "sms" ? await sendSms(env, text) : await sendEmail(env, env.ADMIN_EMAIL, "Your admin sign-in code", `<p>${text}</p>`);
    return sent ? reply({ challenge: id }) : reply({ error: "Could not send the code. Try the other option." }, 502);
  }

  if (path.endsWith("/verify")) {
    const id = String(body.challenge || ""), idHash = await sha(id);
    const row = await env.DB.prepare("UPDATE admin_challenges SET attempts=attempts+1 WHERE id_hash=? AND attempts<5 AND expires_at>? RETURNING code_hash").bind(idHash, new Date().toISOString()).first();
    if (!row) return reply({ error: "Code expired. Start again." }, 401);
    if (!same(await sha(id + String(body.code || "").trim()), row.code_hash)) return reply({ error: "Wrong code." }, 401);
    const used = await env.DB.prepare("DELETE FROM admin_challenges WHERE id_hash=? RETURNING id_hash").bind(idHash).first();
    if (!used) return reply({ error: "Code already used." }, 401);
    const token = rand();
    await env.DB.prepare("INSERT INTO admin_sessions (token_hash,expires_at) VALUES (?,?)").bind(await sha(token), later(SESSION_SECONDS)).run();
    return reply({ ok: true }, 200, cookieFor(request, token, SESSION_SECONDS));
  }
  return reply({ error: "Not found." }, 404);
}

export function loginPage() {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin sign-in</title>
<style>body{font-family:Inter,Arial,sans-serif;max-width:340px;margin:14vh auto;padding:0 20px;color:#101114}input,select,button{box-sizing:border-box;width:100%;padding:12px;margin:6px 0;font-size:16px;border:1px solid #ccc;border-radius:8px}button{background:#101114;color:#fff}#m{color:#b00020}</style>
<h1>Admin sign-in</h1>
<form id="a"><input type="password" name="password" placeholder="Password" autocomplete="current-password" required><select name="channel"><option value="email">Send code to my email</option><option value="sms">Send code to my phone (SMS)</option></select><button>Continue</button></form>
<form id="b" hidden><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" required><button>Sign in</button><button type="button" onclick="location.reload()">Start again</button></form>
<p id="m" role="alert"></p>
<script>
let challenge;
const post=async(p,d)=>{const r=await fetch('/api/admin/auth/'+p,{method:'POST',headers:{'content-type':'application/json','x-apex-admin':'1'},body:JSON.stringify(d)});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Something went wrong.');return j};
const on=(id,fn)=>document.getElementById(id).onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;m.textContent='';try{await fn(Object.fromEntries(new FormData(e.target)))}catch(x){m.textContent=x.message}btn.disabled=false};
on('a',async d=>{challenge=(await post('start',d)).challenge;a.hidden=true;b.hidden=false});
on('b',async d=>{await post('verify',{challenge,code:d.code});location.reload()});
</script></html>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "x-frame-options": "DENY" } });
}
