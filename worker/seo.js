// SEO + AI-search (GEO) layer for ApexSolutions.
//
// What lives here:
//   - Indexable landing pages for each service (/services and /services/<slug>), rendered as plain
//     server-side HTML so search engines and AI crawlers (most of which do not run JavaScript) can read them.
//   - Structured data (schema.org JSON-LD) for the organisation, services, FAQs and breadcrumbs.
//   - robots.txt (with explicit AI-crawler rules), sitemap.xml and llms.txt.
//   - A crawler-readable copy of the home page that is placed inside <div id="root"> and replaced by React.
//
// Prices are read from the Services list managed in the admin dashboard (site_content.services), so the
// pages never contradict the quote form. Edit the copy below to change wording.

export const SITE = {
  name: "ApexSolutions",
  origin: "https://apexsolutions.co.ke",
  phone: "+254745836221",
  phoneDisplay: "+254 745 836 221",
  email: "info@apexsolutions.co.ke",
  whatsapp: "https://wa.me/254745836221",
  // Bump this when the service-page copy changes materially (used as <lastmod> in the sitemap).
  contentUpdated: "2026-12-15",
};

export const siteOrigin = (env) => String(env?.SITE_URL || SITE.origin).replace(/\/+$/, "");
export const isCanonicalHost = (url, origin) => { try { return url.hostname.toLowerCase() === new URL(origin).hostname.toLowerCase(); } catch { return false; } };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ksh = (n) => "KSh " + Number(n).toLocaleString("en-US");
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;

// ---------------------------------------------------------------------------
// Service pages. Each one targets a real search intent and is written to answer the question directly
// in its first paragraph (this is the part search engines and AI assistants quote).
// ---------------------------------------------------------------------------
export const SERVICE_PAGES = [
  {
    slug: "custom-software-development",
    serviceId: "software",
    name: "Custom Software Development",
    title: "Custom Software Development in Nairobi, Kenya",
    description: "ApexSolutions builds custom software, web apps, portals and dashboards for Kenyan businesses, shaped around how you work. Pricing {price:software}.",
    h1: "Custom software development in Nairobi, Kenya",
    summary: "Purpose-built systems, portals and dashboards tailored to how your business actually works.",
    lead: "ApexSolutions is a Nairobi software company that designs and builds custom software for businesses and organisations in Kenya: internal systems, customer portals, web apps and dashboards built around how your team actually works, not around an off-the-shelf template.",
    buildsTitle: "What we build",
    builds: [
      "Business management systems for bookings, orders, inventory, invoicing and reporting",
      "Customer and client portals with secure sign-in",
      "Internal tools and admin dashboards that replace spreadsheets and paper",
      "Web apps with databases, user accounts and different access levels for different roles",
      "Integrations with the tools you already use, such as email, messaging and payment services",
      "New features and fixes for a system you already have",
    ],
    process: [
      ["Discovery", "We start with a conversation about your business, the problem and the people who will use the software."],
      ["Scope and quote", "Scope, timeline and price are confirmed with you in writing, by WhatsApp or email, before work begins."],
      ["Build and review", "We build in stages and show you working software so you can give feedback early, not at the end."],
      ["Launch and support", "We launch on reliable cloud infrastructure and stay available for fixes and improvements."],
    ],
    forWho: [
      "Businesses still running on spreadsheets, paper forms or WhatsApp threads",
      "Startups that need a first working version of their product",
      "Organisations with a process that no off-the-shelf tool handles well",
    ],
    faqs: [
      ["How much does custom software cost in Kenya?", "Custom software and web apps at ApexSolutions are priced {price:software}. The final price depends on the features you need and on integrations such as AI, and it is confirmed in a written quote before any work begins."],
      ["How long does it take to build custom software?", "It depends on scope. A focused internal tool takes far less time than a multi-role platform. After the discovery conversation we confirm a timeline in writing with your quote."],
      ["Can you improve a system we already have?", "Yes. We can add features, fix problems and connect an existing system to other tools. Tell us what you have when you request a quote."],
      ["Can you add AI features to business software?", "Yes. See our AI integration service for chat assistants, document processing and smart search that plug into your own systems."],
      ["Who do you build software for?", "ApexSolutions is based in Nairobi and works with individuals, startups, businesses and organisations across Kenya."],
    ],
    related: ["saas-development", "ai-integration", "process-automation"],
  },
  {
    slug: "saas-development",
    serviceId: "software",
    priceExtra: "A full SaaS product with accounts, subscriptions and dashboards is scoped individually and priced in your written quote after discovery.",
    name: "SaaS Product Development",
    title: "SaaS Product Development in Nairobi, Kenya",
    description: "Turn your idea into a working SaaS product. ApexSolutions builds subscription web apps with user accounts, dashboards and billing in Nairobi, Kenya.",
    h1: "SaaS development for founders and businesses in Kenya",
    summary: "Subscription web apps with accounts, dashboards and integrations, from first working version to launch.",
    lead: "SaaS (software as a service) is software that customers use in the browser, usually on a subscription, without installing anything. ApexSolutions designs and builds SaaS products for founders and businesses in Kenya, from the first working version through to launch and improvement.",
    buildsTitle: "What a SaaS build can include",
    builds: [
      "User accounts, sign-in and role-based access for teams",
      "Subscription plans and payment integration",
      "Separate workspaces for each customer organisation",
      "A customer dashboard and an admin dashboard to manage users and data",
      "Reports, notifications and email or WhatsApp messages",
      "APIs and integrations with other tools your customers use",
      "AI-powered features such as assistants, summaries and smart search",
      "Cloud hosting, backups and monitoring set up for launch",
    ],
    process: [
      ["Validate the idea", "We talk through who the customers are, the problem you solve and what must exist on day one."],
      ["Define the first version", "We agree a focused minimum viable product (MVP), with scope, timeline and price confirmed in writing."],
      ["Build in stages", "You review working software at each stage, so direction can change while change is still cheap."],
      ["Launch and iterate", "We launch, then improve the product using what real users actually do."],
    ],
    forWho: [
      "Founders with a software idea who need a technical partner to build it",
      "Businesses that want to turn an internal tool into a product other companies can subscribe to",
      "Teams replacing a patchwork of spreadsheets and apps with one platform",
    ],
    faqs: [
      ["What is SaaS?", "SaaS stands for software as a service. Customers use the software through a web browser and usually pay a recurring subscription, while the provider runs and maintains it. Examples are online accounting, booking and CRM tools."],
      ["How much does it cost to build a SaaS product in Kenya?", "Custom software and web apps at ApexSolutions are priced {price:software}. A complete SaaS product with accounts, subscriptions and dashboards is scoped individually, so the price is confirmed in a written quote after a discovery conversation."],
      ["What is an MVP and do I need one?", "An MVP, or minimum viable product, is the smallest version of your product that real customers can use. Building it first lets you test demand and learn before paying for features nobody asked for. We recommend it for most new SaaS ideas."],
      ["Can you build the marketing website as well as the app?", "Yes. We design and build websites too, so your product site and your app can be planned together."],
      ["Can a SaaS product include AI features?", "Yes. We can integrate AI into a SaaS product, for example an assistant that answers customer questions or a feature that summarises documents."],
    ],
    related: ["custom-software-development", "ai-integration", "web-design-development"],
  },
  {
    slug: "ai-integration",
    serviceId: "software",
    priceExtra: "AI features are scoped with the system they belong to, so their cost is included in your written quote.",
    name: "AI Integration",
    title: "AI Integration for Business in Kenya",
    description: "Add AI to your business software: chat assistants, document processing, smart search and automation. ApexSolutions integrates AI into real workflows in Kenya.",
    h1: "AI integration for businesses in Kenya",
    summary: "Chat assistants, document processing and smart search built into the software your business already uses.",
    lead: "AI integration means building artificial intelligence into the software and workflows your business already uses, so routine work such as answering questions, reading documents and drafting replies is done faster. ApexSolutions integrates AI into websites, web apps and business systems for organisations in Nairobi and across Kenya.",
    buildsTitle: "Where AI helps",
    builds: [
      "Website and customer-support chat assistants that answer from your own information",
      "Document and form processing, such as pulling details out of invoices, receipts and emails",
      "Smart search across your internal documents and knowledge base",
      "Drafting of replies, summaries and reports inside your own tools",
      "Sorting and routing enquiries, orders and emails automatically",
      "AI features added to an existing web app or SaaS product",
    ],
    process: [
      ["Pick one real task", "We start with a specific job that costs you time today, not with \"AI everywhere\"."],
      ["Prototype with your data", "We test the idea on real examples so you can see whether the results are good enough."],
      ["Integrate and add review", "We connect it to your workflow and keep a person in the loop where mistakes would matter."],
      ["Launch and measure", "We launch, check how it performs in daily use and adjust it."],
    ],
    forWho: [
      "Teams buried in repetitive questions, emails or paperwork",
      "Software owners who want AI features inside an existing product",
      "Businesses that want to use AI but are unsure where to begin",
    ],
    faqs: [
      ["What does AI integration mean?", "It means connecting AI models to your own software, data and processes so they do useful work inside your business, for example answering customer questions, reading documents or drafting content, instead of living in a separate chat window."],
      ["How much does AI integration cost?", "Custom software and web apps at ApexSolutions are priced {price:software}, and the final price depends on the features and AI integrations you need. Because AI features are scoped together with the system they belong to, your written quote covers them."],
      ["Is my business data safe when using AI?", "Before we build anything, we discuss what information an AI feature needs to see and design it to use as little sensitive data as possible. Details are confirmed in your quote."],
      ["Do I need to replace my current systems to use AI?", "Usually not. AI features are normally added to the website, app or tools you already use."],
      ["Can you train my team to use AI?", "Yes. ApexSolutions also runs short digital skills courses, including AI at Work for All Professionals."],
    ],
    related: ["custom-software-development", "process-automation", "saas-development"],
  },
  {
    slug: "web-design-development",
    serviceId: "website",
    name: "Website Design & Development",
    title: "Website Design & Development in Nairobi",
    description: "Fast, responsive website design and development in Nairobi, Kenya, priced {price:website}. Landing pages and full business websites.",
    h1: "Website design and development in Nairobi, Kenya",
    summary: "Fast, responsive, professionally designed websites that present your business well on every device.",
    lead: "ApexSolutions designs and builds fast, responsive, professionally designed websites for businesses, organisations and individuals in Nairobi and across Kenya, so your business looks credible and can be found on every device.",
    buildsTitle: "Websites we build",
    builds: [
      "Business and company websites",
      "Landing pages and single-page sites",
      "Portfolio and case-study sites",
      "Blogs and content sites",
      "Sites with quote forms, contact forms and WhatsApp click-to-chat",
      "Search-friendly foundations: clean structure, fast loading, mobile-first layouts and proper page titles and descriptions",
    ],
    process: [
      ["Discovery", "We learn about your business, your customers and what the website must achieve."],
      ["Design and content", "We design the pages and agree the wording and images with you."],
      ["Build and review", "We build the site, test it on phones and computers and take your feedback."],
      ["Launch and handover", "We publish the site and can set up your domain, hosting and business email."],
    ],
    forWho: [
      "Businesses that do not yet have a website, or have one that looks dated",
      "Professionals and individuals who need a credible online presence",
      "Organisations that need a site that loads fast on mobile data",
    ],
    faqs: [
      ["How much does a website cost in Kenya?", "Website design and development at ApexSolutions is priced {price:website}. {note:website} The exact price is confirmed in a written quote before work starts."],
      ["How long does it take to build a website?", "It depends on the number of pages and how quickly content is ready. We confirm the timeline in writing with your quote."],
      ["Will my website work on phones?", "Yes. Every site we build is responsive, which means it adapts to phones, tablets and computers."],
      ["Do you also set up my domain, hosting and email?", "Yes, we set up domains, hosting and business email. Third-party costs such as domains, hosting and licences are separate from our fees unless the quote says otherwise."],
      ["Will my website show up on Google?", "We build sites with the foundations search engines look for: clean structure, fast loading, mobile-friendly design and proper metadata. No one can honestly guarantee a ranking, but a well-built site gives you the best starting point."],
    ],
    related: ["ecommerce-development", "custom-software-development", "saas-development"],
  },
  {
    slug: "ecommerce-development",
    serviceId: "ecommerce",
    name: "E-commerce & Online Stores",
    title: "E-commerce Website Development in Kenya",
    description: "Online shops with product catalogues, secure ordering and payment integration, built in Nairobi. E-commerce stores priced {price:ecommerce}.",
    h1: "E-commerce website development in Kenya",
    summary: "Online shops with product catalogues, secure ordering and payment integration so you can sell around the clock.",
    lead: "ApexSolutions builds online stores for businesses in Kenya: product catalogues, secure ordering and payment integration, so customers can browse and buy from you at any hour.",
    buildsTitle: "What an online store includes",
    builds: [
      "Product catalogue with categories and clear product pages",
      "Shopping cart and checkout",
      "Payment integration, using the payment methods you need",
      "An admin area where you manage products and orders",
      "Order notifications so you know the moment a sale comes in",
      "Mobile-first design, because most shoppers browse on their phones",
    ],
    process: [
      ["Discovery", "We learn what you sell, how you deliver and how customers prefer to pay."],
      ["Store design", "We design the shop and agree the product structure and checkout steps with you."],
      ["Build and test", "We build the store and test ordering and payment end to end before launch."],
      ["Launch and support", "We launch the store and remain available for fixes and improvements."],
    ],
    forWho: [
      "Shops and brands that want to sell online as well as in person",
      "Businesses that currently take orders by phone or WhatsApp",
      "New online sellers who need a store that is simple to run",
    ],
    faqs: [
      ["How much does an e-commerce website cost in Kenya?", "E-commerce and online stores at ApexSolutions are priced {price:ecommerce}. {note:ecommerce} The exact price is confirmed in a written quote."],
      ["Which payment methods can my store accept?", "We confirm the payment methods you need during discovery and integrate them. Tell us how your customers prefer to pay when you request a quote."],
      ["Can I manage products and orders myself?", "Yes. Your store includes an admin area for managing products and orders without needing a developer."],
      ["Can the store be part of a bigger system?", "Yes. We can connect a store to stock, delivery or reporting tools, or build custom features on top of it."],
    ],
    related: ["web-design-development", "custom-software-development", "process-automation"],
  },
  {
    slug: "process-automation",
    serviceId: "automation",
    name: "Process Automation",
    title: "Business Process Automation in Kenya",
    description: "Replace repetitive manual tasks with reliable digital workflows. ApexSolutions builds business process automation in Kenya, priced {price:automation}.",
    h1: "Business process automation in Kenya",
    summary: "Replacing repetitive manual tasks with reliable digital workflows that save time and reduce errors.",
    lead: "Process automation replaces repetitive manual work, such as copying data between spreadsheets, chasing approvals and sending routine messages, with reliable digital workflows that save time and reduce errors. ApexSolutions designs and builds these workflows for businesses in Kenya.",
    buildsTitle: "What we automate",
    builds: [
      "Lead capture and follow-up reminders",
      "Approval and request workflows",
      "Report and document generation",
      "Moving data between the tools your team uses",
      "Notifications and reminders by email or WhatsApp",
      "AI-assisted steps, such as sorting enquiries or summarising documents",
    ],
    process: [
      ["Map the process", "We walk through how the work happens today and find the slowest, most error-prone steps."],
      ["Design the workflow", "We agree what should be automated, what stays manual and what the result should look like."],
      ["Build and test", "We build the workflow and test it on real cases before it goes live."],
      ["Launch and refine", "We launch it and adjust as your team uses it."],
    ],
    forWho: [
      "Teams that spend hours each week on repetitive admin",
      "Businesses where mistakes creep in during manual data entry",
      "Growing companies whose processes no longer fit a spreadsheet",
    ],
    faqs: [
      ["What is business process automation?", "It is the use of software to carry out repetitive tasks and workflows automatically, so people spend their time on work that needs judgement."],
      ["How much does process automation cost in Kenya?", "Process automation at ApexSolutions is priced {price:automation}. The exact price depends on how many steps and tools are involved and is confirmed in a written quote."],
      ["Which tasks are worth automating first?", "Start with tasks that are repetitive, frequent and rule-based, such as data entry, reminders and report generation. We help you identify them during discovery."],
      ["Can automation include AI?", "Yes. Some steps, such as reading documents or sorting enquiries, work well with AI. See our AI integration service."],
    ],
    related: ["custom-software-development", "ai-integration", "web-design-development"],
  },
];

export const findServicePage = (slug) => SERVICE_PAGES.find((p) => p.slug === slug);

// ---------------------------------------------------------------------------
// Helpers for prices (read from the admin-managed Services list)
// ---------------------------------------------------------------------------
const serviceById = (services, id) => (Array.isArray(services) ? services : []).find((s) => s?.id === id);
function priceText(svc) {
  if (!svc || svc.price == null || svc.price === "") return "quoted individually";
  return (svc.plus ? "from " : "") + ksh(svc.price);
}
function fill(text, services) {
  return String(text)
    .replace(/\{price:([a-z0-9-]+)\}/g, (_, id) => priceText(serviceById(services, id)))
    .replace(/\{note:([a-z0-9-]+)\}/g, (_, id) => serviceById(services, id)?.note || "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,])/g, "$1")
    .trim();
}
function pricingParagraph(page, services) {
  const svc = serviceById(services, page.serviceId);
  const parts = [];
  if (svc && svc.price != null) parts.push(`${svc.title}: ${priceText(svc)}.`);
  if (svc?.note) parts.push(svc.note);
  if (page.priceExtra) parts.push(page.priceExtra);
  parts.push("Every project starts with a discovery conversation. Scope, timeline and price are confirmed in writing before work begins, and anything outside the agreed scope is quoted separately.");
  return parts.join(" ");
}

// ---------------------------------------------------------------------------
// Structured data
// ---------------------------------------------------------------------------
const orgRef = (origin) => ({ "@id": `${origin}/#organization` });
const areaServed = [{ "@type": "City", name: "Nairobi" }, { "@type": "Country", name: "Kenya" }];

export function orgNode(origin, services) {
  return {
    "@type": "ProfessionalService",
    "@id": `${origin}/#organization`,
    name: SITE.name,
    alternateName: "Apex Solutions",
    url: `${origin}/`,
    logo: `${origin}/logo.svg`,
    image: `${origin}/og-image.png`,
    description: "ApexSolutions is an information technology company in Nairobi, Kenya that builds custom software, SaaS products, AI integrations, websites, online stores and business automation, and runs digital skills courses.",
    telephone: SITE.phone,
    email: SITE.email,
    address: { "@type": "PostalAddress", addressLocality: "Nairobi", addressCountry: "KE" },
    areaServed,
    knowsAbout: ["Custom software development", "SaaS development", "AI integration", "Website design and development", "E-commerce development", "Business process automation", "Digital skills training"],
    contactPoint: [{ "@type": "ContactPoint", contactType: "sales", telephone: SITE.phone, email: SITE.email, areaServed: "KE" }],
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "ApexSolutions services",
      itemListElement: SERVICE_PAGES.map((p) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: p.name, url: `${origin}/services/${p.slug}` } })),
    },
  };
}
const websiteNode = (origin) => ({ "@type": "WebSite", "@id": `${origin}/#website`, url: `${origin}/`, name: SITE.name, inLanguage: "en-KE", publisher: orgRef(origin) });
const crumbs = (origin, items) => ({ "@type": "BreadcrumbList", itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${origin}${path}` })) });

export const homeSchema = (origin, services) => ({ "@context": "https://schema.org", "@graph": [orgNode(origin, services), websiteNode(origin)] });

function serviceNode(origin, page, services) {
  const svc = serviceById(services, page.serviceId);
  const node = {
    "@type": "Service",
    "@id": `${origin}/services/${page.slug}#service`,
    name: page.name,
    serviceType: page.name,
    url: `${origin}/services/${page.slug}`,
    description: fill(page.description, services),
    provider: orgRef(origin),
    areaServed,
  };
  if (svc && svc.price != null && svc.price !== "") node.offers = { "@type": "Offer", priceCurrency: "KES", priceSpecification: { "@type": "PriceSpecification", priceCurrency: "KES", minPrice: Number(svc.price) } };
  return node;
}

export function projectSchema(origin, project, canonical) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CreativeWork", name: project.title, url: canonical, description: project.description || `ApexSolutions project case study: ${project.title}`, creator: orgRef(origin), publisher: orgRef(origin) },
      crumbs(origin, [["Home", "/"], [project.title, new URL(canonical).pathname]]),
    ],
  };
}

// ---------------------------------------------------------------------------
// Page shell shared by /services and /services/<slug>
// ---------------------------------------------------------------------------
const CSS = `:root{--ink:#0a0b0c;--mut:#4d535e;--line:#e6e8ec;--bg:#fff;--soft:#f4f6fa;--blue:#1c5ff2;--lime:#b8ec1f;--serif:"Instrument Serif",Georgia,"Times New Roman",serif;--sans:"Inter Tight",Inter,system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
@media(prefers-color-scheme:dark){:root{--ink:#f5f5f2;--mut:#b4b8c0;--line:#2a2d32;--bg:#121315;--soft:#1b1d21;--blue:#6e9bff}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:inherit}.nav{padding:20px clamp(20px,3vw,56px);border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
.brand{display:inline-flex;align-items:center;gap:10px;font-weight:800;letter-spacing:-.02em;text-decoration:none}.brand span{color:var(--blue)}
.nav nav{display:flex;gap:clamp(14px,2.5vw,32px);flex-wrap:wrap;font-size:15px}.nav nav a{text-decoration:none}.nav nav a:hover{text-decoration:underline}
.wrap{max-width:1100px;margin:0 auto;padding:clamp(28px,5vw,64px) clamp(20px,3vw,40px) 40px}
.crumbs{font-size:14px;color:var(--mut);margin:0 0 18px}.crumbs a{color:var(--mut)}
h1{font-family:var(--serif);font-weight:400;font-size:clamp(38px,6vw,72px);line-height:1.04;letter-spacing:-.02em;margin:0 0 20px}
h2{font-size:clamp(24px,3vw,34px);font-weight:600;letter-spacing:-.03em;line-height:1.15;margin:clamp(40px,5vw,64px) 0 14px}
h3{font-size:18px;margin:22px 0 6px;font-weight:600}
.lead{font-size:clamp(18px,1.8vw,22px);line-height:1.6;max-width:62ch;margin:0 0 26px}
p,li{font-size:17px}p{margin:0 0 14px;max-width:70ch}ul{padding-left:20px;max-width:70ch}li{margin:6px 0}
.cta{display:flex;gap:12px;flex-wrap:wrap;margin:6px 0 8px}
.btn{display:inline-block;padding:13px 22px;border-radius:999px;font-weight:600;text-decoration:none;border:1.5px solid var(--ink)}
.btn.solid{background:var(--blue);border-color:var(--blue);color:#fff}
ol.steps{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;max-width:none}
ol.steps li{background:var(--soft);border-radius:14px;padding:18px;margin:0}ol.steps b{display:block;font-size:17px;margin-bottom:4px}ol.steps li span{font-size:15px;color:var(--mut);display:block}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin:10px 0}
.card{border:1px solid var(--line);border-radius:16px;padding:20px;text-decoration:none;display:block;background:var(--soft)}.card:hover{border-color:var(--blue)}
.card b{font-size:19px;display:block;margin-bottom:6px}.card span{color:var(--mut);font-size:15px;display:block}.card em{font-style:normal;color:var(--blue);font-size:14px;font-weight:600;display:block;margin-top:10px}
.band{background:var(--soft);border-radius:20px;padding:clamp(22px,3.5vw,40px);margin-top:clamp(40px,5vw,64px)}.band h2{margin-top:0}
footer.site{margin-top:60px;border-top:1px solid var(--line);padding:28px clamp(20px,3vw,56px) 40px;color:var(--mut);font-size:15px}
footer.site .cols{display:flex;gap:30px 60px;flex-wrap:wrap}footer.site a{color:var(--ink)}footer.site ul{list-style:none;padding:0;margin:6px 0 0}footer.site li{font-size:15px;margin:4px 0}`;

const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="46 55 305 262" width="34" height="29" aria-hidden="true"><path fill="#1d5ff3" d="M250 97 350 316.5H150z"/><path fill="#0a0b0c" d="M170 72 293.5 316.5H46.5z"/><path fill="#2a2d32" d="M170 72 204.5 140h-69z"/><circle cx="170" cy="73" r="18" fill="#b8ec1e"/></svg>`;
const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%231c5ff2'/%3E%3Cpath fill='%23b8ec1e' d='M32 12 52 52H12z'/%3E%3C/svg%3E";

function shell({ origin, path, title, description, body, graph }) {
  const url = `${origin}${path}`;
  const fullTitle = `${title} | ${SITE.name}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<meta name="theme-color" content="#1c5ff2">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:locale" content="en_KE">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${origin}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(fullTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${origin}/og-image.png">
<link rel="icon" href="${FAVICON}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;600;800&family=Instrument+Serif&display=swap" rel="stylesheet">
<style>${CSS}</style>
${jsonLd({ "@context": "https://schema.org", "@graph": graph })}
</head>
<body>
<header class="nav"><a class="brand" href="/">${LOGO}<div>APEX<span>SOLUTIONS</span></div></a>
<nav aria-label="Main"><a href="/">Home</a><a href="/services">Services</a><a href="/#about">About</a><a href="/#contact">Contact</a><a href="/#book">Get a quote</a></nav></header>
${body}
<footer class="site"><div class="cols">
<div><strong>${SITE.name}</strong><br>Information technology company in Nairobi, Kenya.<br><a href="tel:${SITE.phone}">${SITE.phoneDisplay}</a> · <a href="mailto:${SITE.email}">${SITE.email}</a> · <a href="${SITE.whatsapp}">WhatsApp</a></div>
<div><strong>Services</strong><ul>${SERVICE_PAGES.map((p) => `<li><a href="/services/${p.slug}">${esc(p.name)}</a></li>`).join("")}</ul></div>
</div></footer>
</body>
</html>`;
}

const ctaBlock = `<div class="cta"><a class="btn solid" href="/#book">Get a written quote</a><a class="btn" href="${SITE.whatsapp}">Chat on WhatsApp</a></div>`;

export function renderServicePage(origin, page, services, projects = []) {
  const path = `/services/${page.slug}`;
  const description = fill(page.description, services);
  const related = page.related.map(findServicePage).filter(Boolean);
  const faqs = page.faqs.map(([q, a]) => [q, fill(a, services)]);
  const work = (projects || []).slice(0, 3);
  const body = `<main class="wrap">
<p class="crumbs"><a href="/">Home</a> › <a href="/services">Services</a> › ${esc(page.name)}</p>
<h1>${esc(page.h1)}</h1>
<p class="lead">${esc(page.lead)}</p>
${ctaBlock}
<h2>${esc(page.buildsTitle)}</h2>
<ul>${page.builds.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
<h2>Who it is for</h2>
<ul>${page.forWho.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
<h2>How we work</h2>
<ol class="steps">${page.process.map(([t, d], i) => `<li><b>${i + 1}. ${esc(t)}</b><span>${esc(d)}</span></li>`).join("")}</ol>
<h2>Pricing</h2>
<p>${esc(pricingParagraph(page, services))}</p>
<h2>Frequently asked questions</h2>
${faqs.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}
${work.length ? `<h2>Recent work</h2><ul>${work.map((p) => `<li><a href="/project/${encodeURIComponent(p.slug)}">${esc(p.title)}</a></li>`).join("")}</ul>` : ""}
<div class="band"><h2>Tell us what you need</h2><p>Share a few details and we reply with a written scope, timeline and price. ApexSolutions is based in Nairobi, Kenya and works with clients across the country.</p>${ctaBlock}</div>
<h2>Related services</h2>
<div class="cards">${related.map((r) => `<a class="card" href="/services/${r.slug}"><b>${esc(r.name)}</b><span>${esc(r.summary)}</span><em>Learn more →</em></a>`).join("")}</div>
</main>`;
  const graph = [
    orgNode(origin, services),
    serviceNode(origin, page, services),
    { "@type": "FAQPage", mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    crumbs(origin, [["Home", "/"], ["Services", "/services"], [page.name, path]]),
  ];
  return shell({ origin, path, title: page.title, description, body, graph });
}

export function renderServicesHub(origin, services) {
  const title = "Software, Web Design & AI Services in Kenya";
  const description = "Custom software, SaaS development, AI integration, website design, e-commerce and business automation for businesses in Nairobi and across Kenya.";
  const body = `<main class="wrap">
<p class="crumbs"><a href="/">Home</a> › Services</p>
<h1>Software, web design and AI services in Nairobi</h1>
<p class="lead">ApexSolutions is a Nairobi information technology company. We build custom software, SaaS products, AI integrations, websites, online stores and automated workflows for businesses and organisations across Kenya.</p>
${ctaBlock}
<h2>What we do</h2>
<div class="cards">${SERVICE_PAGES.map((p) => { const svc = serviceById(services, p.serviceId); const showPrice = svc && svc.price != null && p.serviceId !== "software"; return `<a class="card" href="/services/${p.slug}"><b>${esc(p.name)}</b><span>${esc(p.summary)}</span>${showPrice ? `<span>Pricing: ${esc(priceText(svc))}</span>` : ""}<em>Learn more →</em></a>`; }).join("")}</div>
<div class="band"><h2>Not sure which service you need?</h2><p>Tell us the problem you are trying to solve. We will recommend the simplest approach and confirm scope, timeline and price in writing before work begins.</p>${ctaBlock}</div>
</main>`;
  const graph = [
    orgNode(origin, services),
    { "@type": "CollectionPage", "@id": `${origin}/services#page`, url: `${origin}/services`, name: title, isPartOf: { "@id": `${origin}/#website` }, about: orgRef(origin) },
    { "@type": "ItemList", itemListElement: SERVICE_PAGES.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${origin}/services/${p.slug}`, name: p.name })) },
    crumbs(origin, [["Home", "/"], ["Services", "/services"]]),
  ];
  return shell({ origin, path: "/services", title, description, body, graph });
}

// ---------------------------------------------------------------------------
// Home page: crawler-readable copy placed inside <div id="root"> (React replaces it on load)
// and a real link row to the service pages so they are discoverable from the home page.
// ---------------------------------------------------------------------------
export const HOME_CSS = `<style>.seo-prerender{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.seo-links{padding:18px 0 0;margin-top:18px;border-top:1px solid var(--line);font-size:13px;color:var(--mut);line-height:1.9}.seo-links a{color:var(--fg);text-decoration:none;margin-right:16px;white-space:nowrap}.seo-links a:hover{text-decoration:underline}</style><noscript><style>.seo-prerender{position:static!important;width:auto!important;height:auto!important;overflow:visible!important;clip:auto!important;white-space:normal!important;padding:24px;font-family:system-ui,sans-serif;line-height:1.6}</style></noscript>`;

export function renderHomePrerender(origin, services, projects = [], courses = []) {
  const shown = (Array.isArray(services) ? services : []).filter((s) => s && s.onSite !== false && s.desc);
  return `<div class="seo-prerender"><header><p><strong>${SITE.name}</strong>: information technology company in Nairobi, Kenya</p>
<nav aria-label="Main"><a href="/services">Services</a> <a href="/#about">About</a> <a href="/#elearning">E-learning</a> <a href="/#contact">Contact</a> <a href="/#book">Get a quote</a></nav></header>
<main><h1>Custom software, SaaS, AI integration and web design in Nairobi, Kenya</h1>
<p>ApexSolutions is an information technology company based in Nairobi, Kenya. We design and build custom software, SaaS products, AI integrations, websites, online stores and automated business workflows for individuals, startups, businesses and organisations across Kenya, and we run short digital skills courses.</p>
<h2>Our services</h2>
<ul>${SERVICE_PAGES.map((p) => `<li><a href="/services/${p.slug}">${esc(p.name)}</a>: ${esc(p.summary)}</li>`).join("")}</ul>
${shown.length ? `<h2>What clients ask us for</h2><ul>${shown.map((s) => `<li><strong>${esc(s.title)}</strong>: ${esc(s.desc)}${s.price != null ? ` Pricing: ${esc(priceText(s))}.` : ""}${s.note ? ` ${esc(s.note)}` : ""}</li>`).join("")}</ul>` : ""}
<h2>How we work</h2>
<p>Every project starts with a discovery conversation. Scope, timeline and price are confirmed with you in writing, by WhatsApp or email, before work begins. Anything outside the agreed scope is quoted separately.</p>
${projects.length ? `<h2>Case studies</h2><ul>${projects.slice(0, 12).map((p) => `<li><a href="/project/${encodeURIComponent(p.slug)}">${esc(p.title)}</a></li>`).join("")}</ul>` : ""}
${courses.length ? `<h2>Digital skills courses</h2><ul>${courses.slice(0, 12).map((c) => `<li><strong>${esc(c.title)}</strong>${c.sub ? `: ${esc(c.sub)}` : ""}</li>`).join("")}</ul>` : ""}
<h2>Contact ApexSolutions</h2>
<p>Phone and WhatsApp: <a href="tel:${SITE.phone}">${SITE.phoneDisplay}</a>. Email: <a href="mailto:${SITE.email}">${SITE.email}</a>. Location: Nairobi, Kenya.</p></main></div>`;
}

export function renderHomeLinks() {
  return `<nav class="seo-links" id="seo-links" aria-label="Our services"><strong>Services:</strong> ${SERVICE_PAGES.map((p) => `<a href="/services/${p.slug}">${esc(p.name)}</a>`).join(" ")}</nav><script>(function(){var f=document.getElementById("foot"),n=document.getElementById("seo-links");if(f&&n)f.appendChild(n)})()</script>`;
}

// ---------------------------------------------------------------------------
// robots.txt, sitemap.xml, llms.txt
// ---------------------------------------------------------------------------
// Crawlers that fetch pages for AI search, answers and model training. We want to be visible to all of them.
export const AI_BOTS = [
  "OAI-SearchBot", "GPTBot", "ChatGPT-User",
  "ClaudeBot", "Claude-SearchBot", "Claude-User", "anthropic-ai",
  "PerplexityBot", "Perplexity-User",
  "Google-Extended", "Applebot", "Applebot-Extended", "CCBot", "cohere-ai", "MistralAI-User", "DuckAssistBot",
];

export function robotsTxt(origin) {
  const rules = "Allow: /\nDisallow: /api/\nDisallow: /account\n";
  return `# ApexSolutions: all search engines and AI assistants are welcome to read the public pages.\nUser-agent: *\n${rules}\n# AI search and assistant crawlers (repeated here because a named group replaces the * group)\n${AI_BOTS.map((b) => `User-agent: ${b}`).join("\n")}\n${rules}\nSitemap: ${origin}/sitemap.xml\n`;
}

export function sitemapXml(origin, projects = []) {
  const u = (path, lastmod, priority) => `<url><loc>${origin}${path}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}${priority ? `<priority>${priority}</priority>` : ""}</url>`;
  const entries = [
    u("/", SITE.contentUpdated, "1.0"),
    u("/services", SITE.contentUpdated, "0.9"),
    ...SERVICE_PAGES.map((p) => u(`/services/${p.slug}`, SITE.contentUpdated, "0.8")),
    ...projects.map((p) => u(`/project/${encodeURIComponent(p.slug)}`, p.created_at ? new Date(p.created_at).toISOString().slice(0, 10) : "", "0.6")),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join("")}</urlset>`;
}

export function llmsTxt(origin, services, projects = []) {
  const lines = [
    `# ${SITE.name}`,
    "",
    `> ${SITE.name} is an information technology company in Nairobi, Kenya. It builds custom software, SaaS products, AI integrations, websites, online stores and business process automation for individuals, startups, businesses and organisations across Kenya, and runs short digital skills courses.`,
    "",
    "## Services",
    ...SERVICE_PAGES.map((p) => `- [${p.name}](${origin}/services/${p.slug}): ${p.summary}`),
    "",
    "## Pricing",
    ...(services || []).filter((s) => s && s.onSite !== false && s.price != null).map((s) => `- ${s.title}: ${priceText(s)}.${s.note ? " " + s.note : ""}`),
    "- Scope, timeline and price are confirmed in writing before work begins.",
    "",
    "## Key pages",
    `- [Home](${origin}/): Overview of ApexSolutions`,
    `- [All services](${origin}/services): Software, web design and AI services`,
    ...(projects.length ? ["", "## Case studies", ...projects.slice(0, 12).map((p) => `- [${p.title}](${origin}/project/${encodeURIComponent(p.slug)})`)] : []),
    "",
    "## Contact",
    `- Email: ${SITE.email}`,
    `- Phone and WhatsApp: ${SITE.phoneDisplay}`,
    "- Location: Nairobi, Kenya",
    "",
  ];
  return lines.join("\n");
}
