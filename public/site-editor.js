/* Click-to-edit layer. Only injected into /site-preview on the admin hostname.
   The admin dashboard (parent window) switches edit mode on and collects the changes. */
(function () {
  window.__APEX_EDITOR = true;
  var A = window.ApexSite, on = false, current = null, hover = null;
  var ORIGIN = location.origin;
  function send(msg) { try { parent.postMessage(msg, ORIGIN); } catch (e) {} }

  var css = document.createElement("style");
  css.textContent =
    ".apx-edit [data-apx-hover]{outline:2px dashed #7f74e0!important;outline-offset:3px;cursor:text!important;background:rgba(127,116,224,.10)!important}" +
    ".apx-edit [data-apx-lock]{outline:2px dashed #c9c9d6!important;outline-offset:3px;cursor:not-allowed!important}" +
    ".apx-edit [contenteditable]{outline:2px solid #7f74e0!important;outline-offset:3px;background:#fff!important;color:#17122f!important;cursor:text!important;-webkit-user-select:text;user-select:text}" +
    ".apx-edit *{scroll-behavior:auto!important}";
  document.head.appendChild(css);

  function blockAt(t) {
    for (var el = t; el && el !== document.body; el = el.parentElement) {
      if (A.isBlock(el)) return el;
    }
    return null;
  }
  function locked(el) { return el && el.closest(A.LOCKED); }

  document.addEventListener("mouseover", function (e) {
    if (!on || current) return;
    var b = blockAt(e.target), l = b && locked(b) ? b : null;
    if (hover) { hover.removeAttribute("data-apx-hover"); hover.removeAttribute("data-apx-lock"); }
    hover = b;
    if (b) b.setAttribute(l ? "data-apx-lock" : "data-apx-hover", "");
  }, true);
  document.addEventListener("mouseout", function () {
    if (hover) { hover.removeAttribute("data-apx-hover"); hover.removeAttribute("data-apx-lock"); hover = null; }
  }, true);

  function finish(commit) {
    if (!current) return;
    var el = current, orig = el.__apxOrig, before = el.__apxBefore;
    current = null;
    el.removeAttribute("contenteditable");
    el.removeEventListener("keydown", onKey);
    el.removeEventListener("blur", onBlur);
    var value = A.norm(el.textContent);
    if (!commit || !value || value === before) { A.setText(el, before); return; }
    A.setText(el, value);
    send({ type: "apex-edit", original: orig, value: value });
  }
  function onKey(e) {
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    else if (e.key === "Escape") { e.preventDefault(); finish(false); }
    e.stopPropagation();
  }
  function onBlur() { finish(true); }

  function begin(el) {
    current = el;
    el.__apxOrig = A.originalOf(el);
    el.__apxBefore = A.norm(el.textContent);
    // Flatten split-word headings to plain text while editing.
    if (el.hasAttribute("data-split") && el.firstElementChild) el.textContent = el.__apxBefore;
    el.setAttribute("contenteditable", "plaintext-only");
    if (el.contentEditable !== "plaintext-only") el.setAttribute("contenteditable", "true");
    el.removeAttribute("data-apx-hover");
    el.addEventListener("keydown", onKey);
    el.addEventListener("blur", onBlur);
    el.focus();
    var r = document.createRange(); r.selectNodeContents(el);
    var s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  // While edit mode is on, clicks edit text instead of navigating or opening things.
  ["click", "mousedown", "mouseup", "touchend", "submit"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (!on) return;
      if (current && current.contains(e.target)) return;
      if (type === "click") {
        if (current) finish(true);
        var b = blockAt(e.target);
        if (b && locked(b)) { send({ type: "apex-locked" }); }
        else if (b) begin(b);
      }
      e.preventDefault(); e.stopPropagation();
    }, true);
  });

  window.addEventListener("message", function (e) {
    if (e.origin !== ORIGIN || !e.data) return;
    if (e.data.type === "apex-edit-mode") {
      if (!e.data.on) finish(true);
      on = !!e.data.on;
      document.documentElement.classList.toggle("apx-edit", on);
    } else if (e.data.type === "apex-goto" && /^[a-z]{3,12}$/.test(e.data.page)) {
      location.hash = e.data.page;
    }
  });
  send({ type: "apex-editor-ready" });
})();
