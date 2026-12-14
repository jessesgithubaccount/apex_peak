// Usage: node scripts/hash-password.mjs   (type the password when asked)
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
const rl = createInterface({ input: process.stdin, output: process.stdout });
const pw = await rl.question("New admin password (12+ characters): "); rl.close();
if (pw.length < 12) { console.error("Too short."); process.exit(1); }
const salt = randomBytes(16);
console.log(salt.toString("hex") + ":" + pbkdf2Sync(pw, salt, 100000, 32, "sha256").toString("hex"));
