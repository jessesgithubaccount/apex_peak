/* Applies content edited in the admin dashboard to the public website:
   - wording overrides (Site text)
   - the Services lists on the home and Services pages
   Courses, page titles and the quote-form services are read straight from window.__SITE by the site itself. */
(function () {
  var S = window.__SITE || {};
  var texts = S.texts || {};
  var origMap = new WeakMap();
  var SKIP = "script,style,noscript,svg,textarea,input,select,option,iframe,code,pre,template";
  var SELECT = "h1,h2,h3,h4,h5,p,a,button,span,li,label,small,strong,em,b,i,div,figcaption,summary,td,th,dt,dd";
  // Regions that are managed elsewhere in the admin (Services, Courses, Projects) and so are not editable as plain text.
  var LOCKED = ".svc,.wwd-list,#elGrid,#elTabs,#elSel,#elCount,#elCourse,.pj-grid,#quoteModal,#ctaTpl";

  function norm(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  /* A "text block" is an element that holds only text (or a split-word heading). */
  function isBlock(el) {
    if (!el || el.nodeType !== 1 || el.matches(SKIP)) return false;
    if (el.hasAttribute("data-split")) return !!norm(el.textContent);
    if (el.closest("[data-split]")) return false; // words inside an animated heading belong to the heading
    if (!el.firstChild) return false;
    for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1) return false;
    return !!norm(el.textContent);
  }
  function setText(el, value) {
    var cur = norm(el.textContent);
    if (!origMap.has(el)) origMap.set(el, cur);
    if (el.hasAttribute("data-split") && el.firstElementChild) {
      el.innerHTML = value.split(" ").map(function (w, i) {
        return '<span class="w"><span class="wi" style="--i: ' + i + ';">' + esc(w) + "</span></span>";
      }).join(" ");
      return;
    }
    var first = null;
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) { if (!first) { first = n; n.nodeValue = value; } else n.nodeValue = ""; }
    }
    if (!first) el.textContent = value;
  }
  function originalOf(el) { return origMap.has(el) ? origMap.get(el) : norm(el.textContent); }

  function applyTexts(root) {
    var keys = Object.keys(texts);
    if (!keys.length) return;
    var list = root.querySelectorAll ? [].slice.call(root.querySelectorAll(SELECT)) : [];
    if (root.nodeType === 1) list.unshift(root);
    list.forEach(function (el) {
      if (!isBlock(el) || el.closest(LOCKED)) return;
      var cur = norm(el.textContent), key = origMap.has(el) ? origMap.get(el) : cur;
      if (cur === key && Object.prototype.hasOwnProperty.call(texts, key) && texts[key] !== key) setText(el, texts[key]);
    });
  }

  var ARROW = '<svg viewBox="0 0 24 24"><path d="M7 17L17 7M8 7h9v9"></path></svg>';
  function rows(kind) {
    return S.services.filter(function (x) { return x.onSite !== false; }).map(function (x) {
      if (kind === "home") {
        return '<a class="srow rv in" href="#services" data-nav="services" data-cursor="Learn More"><h3>' + esc(x.title) + "</h3><p>" + esc(x.desc) +
          '</p><span class="tag"><span class="tg">' + esc(x.tag) + '</span><span class="lm">Learn More</span> ' + ARROW + "</span></a>";
      }
      return '<a class="srow rv in" href="#book" data-cursor="Get Quote"><h3>' + esc(x.title) + "</h3><p>" + esc(x.desc) +
        '</p><span class="tag">' + esc(x.tag) + " " + ARROW + "</span></a>";
    }).join("");
  }
  function syncServices() {
    if (!Array.isArray(S.services)) return;
    var sig = JSON.stringify(S.services.filter(function (x) { return x.onSite !== false; }));
    [[".wwd-list", "home"], [".svc", "page"]].forEach(function (p) {
      [].slice.call(document.querySelectorAll(p[0])).forEach(function (c) {
        if (c.getAttribute("data-apx") !== sig) { c.innerHTML = rows(p[1]); c.setAttribute("data-apx", sig); }
      });
    });
  }

  /* Course cover images on the catalogue cards and course page, and the "Start learning" button for courses whose lessons are open.
     The course pages themselves are drawn by the site's own script, so this only adds to what it draws. */
  var courseCss = false;
  function syncCourses() {
    if (!Array.isArray(S.courses)) return;
    if (!courseCss) {
      courseCss = true;
      var st = document.createElement("style");
      st.textContent = ".cc-cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.has-cover>svg{display:none}.enroll.start{margin-bottom:10px;background:var(--lime);color:var(--black)}";
      document.head.appendChild(st);
    }
    var byId = {}, byTitle = {};
    S.courses.forEach(function (c) { byId[c.id] = c; byTitle[norm(c.title)] = c; });
    [].forEach.call(document.querySelectorAll("#elGrid .cc"), function (card) {
      var c = byId[card.getAttribute("data-id")], box = card.querySelector(".cc-img");
      if (c && c.cover && box && !box.querySelector(".cc-cover")) {
        box.classList.add("has-cover");
        box.insertAdjacentHTML("afterbegin", '<img class="cc-cover" src="' + esc(c.cover) + '" alt="" loading="lazy">');
      }
    });
    var page = document.getElementById("elCourse"), h = page && !page.hidden && page.querySelector(".cp-head h2");
    var c2 = h && byTitle[norm(h.textContent)];
    if (c2) {
      var prev = page.querySelector(".cp-prev");
      if (c2.cover && prev && !prev.querySelector(".cc-cover")) {
        prev.classList.add("has-cover");
        prev.insertAdjacentHTML("afterbegin", '<img class="cc-cover" src="' + esc(c2.cover) + '" alt="" loading="lazy">');
      }
      var enroll = page.querySelector(".cp-card-b .enroll");
      if (c2.open === true && enroll && !window.__APEX_EDITOR && !page.querySelector(".enroll.start")) {
        enroll.insertAdjacentHTML("beforebegin", '<a class="btn solid enroll start" href="/learn/' + encodeURIComponent(c2.id) + '"><span>Start learning</span></a>');
      }
    }
  }

  var queued = false;
  function run() {
    queued = false;
    syncServices();
    syncCourses();
    applyTexts(document.body);
  }
  function schedule() { if (!queued) { queued = true; setTimeout(run, 40); } }

  window.ApexSite = { norm: norm, isBlock: isBlock, setText: setText, originalOf: originalOf, LOCKED: LOCKED, SELECT: SELECT };

  function start() {
    run();
    if (Object.keys(texts).length || Array.isArray(S.services) || Array.isArray(S.courses) || window.__APEX_EDITOR) {
      new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
