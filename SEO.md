# SEO and AI-search notes

All SEO code lives in `worker/seo.js`; `worker/index.js` only wires it in.

## What the Worker now serves
| URL | What it is |
| --- | --- |
| `/` | The site, with crawler-readable copy inside `<div id="root">` (React replaces it) + rich JSON-LD |
| `/services` | Hub page listing every service |
| `/services/<slug>` | Six indexable landing pages (custom software, SaaS, AI integration, web design, e-commerce, automation) with FAQ + Service + Breadcrumb schema |
| `/sitemap.xml`, `/robots.txt`, `/llms.txt` | Sitemap, crawler rules (AI crawlers allowed), plain-text site summary for AI assistants |

## Editing
- Service page wording, FAQs and slugs: `SERVICE_PAGES` in `worker/seo.js`. Bump `SITE.contentUpdated` when you change them.
- Prices on those pages come from Admin -> Services (ids `software`, `website`, `ecommerce`, `automation`), so they stay in sync with the quote form.
- Canonical domain: `SITE.origin` (override with a `SITE_URL` var in `wrangler.jsonc`). Any other hostname (e.g. `*.workers.dev`) is served with `noindex`.
- Home page title/description: Admin -> Site titles overrides the defaults in `legacy.html` / `site-defaults.json`. If you saved a custom home title before, update it there too.

## Do these outside the code
1. Google Search Console: add `apexsolutions.co.ke`, submit `/sitemap.xml`, then "Request indexing" for `/` and each `/services/...` page.
2. Bing Webmaster Tools: import from Search Console (Bing also feeds ChatGPT search and other assistants).
3. Google Business Profile for the Nairobi office (this drives "near me" and map results).
4. Set `"workers_dev": false` in `wrangler.jsonc` once the custom domain works, and add a `www` redirect to the apex domain.
5. Add `sameAs` links (LinkedIn, X, Facebook, GitHub) to `orgNode()` in `seo.js` once those profiles exist.
