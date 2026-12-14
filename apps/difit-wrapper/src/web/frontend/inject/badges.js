// dif web shell: review thread badges inside difit. Concatenated after the
// other injected parts; it has its own scope.
(function () {
  "use strict";
  // ===== Category, severity, and outdated badges =====
  // `/__wrap/threads-meta.json` maps each projected local thread id to its
  // canonical category, severity, and outdated flag, which difit cannot hold.
  // They are set as data attributes on `#comment-thread-<id>` (the attribute
  // mechanism the PR restyling uses) and shown as a small label.
  var meta = {};
  var style = document.createElement("style");
  style.textContent = [
    ".dif-thread-badge{display:flex;gap:4px;margin:4px 8px 0;font-size:11px;line-height:1.4}",
    ".dif-thread-badge span{border:1px solid rgba(128,128,128,.4);border-radius:4px;padding:0 5px}",
    "[data-dif-category=finding]{border-left-color:#d29922!important}",
    "[data-dif-severity=critical] .dif-thread-badge .sev,[data-dif-severity=high] .dif-thread-badge .sev{color:#f85149;border-color:rgba(248,81,73,.5)}",
    "[data-dif-outdated=true]>.dif-thread-badge .old{font-style:italic}"
  ].join("\n");
  document.head.appendChild(style);

  function setAttr(element, name, value) {
    if (value === null || value === undefined) element.removeAttribute(name);
    else if (element.getAttribute(name) !== String(value)) element.setAttribute(name, String(value));
  }
  function badgeHtml(entry) {
    return '<span class="cat">' + entry.category + "</span>"
      + (entry.severity ? '<span class="sev">' + entry.severity + "</span>" : "")
      + (entry.outdated ? '<span class="old">outdated</span>' : "");
  }
  function decorate() {
    document.querySelectorAll('[id^="comment-thread-"]').forEach(function (threadEl) {
      var id = threadEl.id.slice("comment-thread-".length);
      var entry = Object.hasOwn(meta, id) ? meta[id] : null;
      setAttr(threadEl, "data-dif-category", entry ? entry.category : null);
      setAttr(threadEl, "data-dif-severity", entry && entry.severity ? entry.severity : null);
      setAttr(threadEl, "data-dif-outdated", entry && entry.outdated ? "true" : null);
      var badge = threadEl.querySelector(":scope > .dif-thread-badge");
      var plain = !entry || (entry.category === "comment" && !entry.severity && !entry.outdated);
      if (plain) {
        if (badge) badge.remove();
        return;
      }
      if (!badge) {
        badge = document.createElement("div");
        badge.className = "dif-thread-badge";
        threadEl.insertBefore(badge, threadEl.children[1] || null);
      }
      var html = badgeHtml(entry);
      if (badge.innerHTML !== html) badge.innerHTML = html;
    });
  }
  function poll() {
    fetch("/__wrap/threads-meta.json", { cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (json) { if (json) { meta = json; decorate(); } })
      .catch(function () { /* keep the last known badges */ });
  }
  var timer = null;
  new MutationObserver(function () {
    window.clearTimeout(timer);
    timer = window.setTimeout(decorate, 60);
  }).observe(document.documentElement, { childList: true, subtree: true });
  poll();
  window.setInterval(poll, 2000);
})();
