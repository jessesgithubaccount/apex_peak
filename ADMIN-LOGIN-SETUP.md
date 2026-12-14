# Admin sign-in setup (password + email/SMS code)

1. Delete the Cloudflare Access application for admin.apexsolutions.co.ke, if you made one (Zero Trust > Access > Applications).
2. `npm install`
3. `node scripts/hash-password.mjs` and copy the line it prints.
4. Add each secret with `npx wrangler secret put NAME`:
   - ADMIN_PASSWORD_HASH (the line from step 3)
   - ADMIN_EMAIL (where codes go)
   - MAIL_FROM, e.g. `ApexSolutions <no-reply@apexsolutions.co.ke>`
   - RESEND_API_KEY (verify apexsolutions.co.ke in Resend first)
   - ADMIN_PHONE, e.g. +2547XXXXXXXX
   - AT_USERNAME and AT_API_KEY (Africa's Talking, needs SMS credit)
5. `npm run db:migrate:remote`
6. `npm run build`, then `npm run deploy`
7. Open https://admin.apexsolutions.co.ke and test both email and SMS.
