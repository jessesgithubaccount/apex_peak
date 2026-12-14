-- Admin sign-in now uses Cloudflare Access, so the password-session table is no longer needed.
DROP TABLE IF EXISTS admin_sessions;
