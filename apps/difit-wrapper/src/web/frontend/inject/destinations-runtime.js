  // difit saves comments with fetch; tag the armed save for the shell.
  var nativeFetch = window.fetch.bind(window);
  var commentSessions = new Map();

  function gateFor(target) {
    var selection = ["base", "target", "baseMode"].map(function (key) { return target.searchParams.get(key); });
    var session = JSON.stringify(selection);
    if (!commentSessions.has(session)) commentSessions.set(session, window.difCreateCommentSaveGate());
    return commentSessions.get(session);
  }
  window.difCommentWritesPending = function () {
    return !!(prIntent || prMessageIds.size || prCaptureFailed
      || Array.from(commentSessions.values()).some(function (gate) { return !gate.canReload(); }));
  };
  if (typeof Storage !== "undefined") {
    window.difWatchCommentStorage(window.localStorage, function (added) {
      if (!prIntent || !prIntent.body) return;
      added.forEach(function (candidate) {
        if (candidate.author === "User" && candidate.body.trim() === prIntent.body) {
          prIntent.ids.add(candidate.id);
        }
      });
    });
  }

  function commentTarget(input) {
    var url = typeof input === "string" || input instanceof URL ? input : (input && input.url) || "";
    try {
      var target = new URL(url, window.location.href);
      return target.origin === window.location.origin ? target : null;
    } catch (err) { return null; }
  }
  function requestMethod(input, init) {
    return ((init && init.method) || (input && input.method) || "GET").toUpperCase();
  }
  function isArmed(armedAt) { return armedAt && Date.now() - armedAt < ARM_WINDOW_MS; }
  function withHeader(init, name, value) {
    var tagged = Object.assign({}, init);
    var headers = new Headers((init && init.headers) || {});
    headers.set(name, value);
    tagged.headers = headers;
    return tagged;
  }
  window.fetch = function (input, init) {
    var method = requestMethod(input, init);
    var target = commentTarget(input);
    if (method === "GET" && target && target.pathname === "/api/comments-json") {
      return gateFor(target).read(function () { return nativeFetch(input, init); });
    }
    if (method !== "POST" || !target || target.pathname !== "/api/comments") return nativeFetch(input, init);
    var commentSaveGate = gateFor(target);
    var body = init && init.body;
    finishPrIntent();
    if (prMessageIds.size || prCaptureFailed) {
      var incomplete = prCaptureFailed;
      var ids = Array.from(prMessageIds);
      prCaptureFailed = false;
      prMessageIds.clear();
      var tagged = withHeader(init, DEST_HEADER, "github");
      if (ids.length) tagged = withHeader(tagged, PR_MESSAGES_HEADER, ids.join(","));
      return commentSaveGate.pr(function () {
        if (incomplete || !ids.length) return Promise.resolve(new Response(null, { status: 409 }));
        return nativeFetch(input, tagged).then(function (response) {
          window.setTimeout(refreshDestinations, 300);
          return response;
        });
      }, body, ids);
    }
    if (isArmed(armedSendNowAt)) {
      armedSendNowAt = 0;
      init = withHeader(init, SEND_HEADER, "now");
    }
    return commentSaveGate.local(function () { return nativeFetch(input, init); }, body);
  };
  var nativeBeacon = navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon = function (url, body) {
    // The unload snapshot bypasses acknowledged save ordering and may be stale.
    var target = commentTarget(url);
    if (target && target.pathname === "/api/comments") return false;
    return nativeBeacon(url, body);
  };

  // ---- restyle PR comments ----
  function setAttr(element, name, value) {
    if (value == null) { if (element.hasAttribute(name)) element.removeAttribute(name); }
    else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  }
  function badgeLabel(entry) {
    if (entry.status === "published") return "On PR";
    if (entry.status === "draft") return "PR draft";
    if (entry.status === "failed") return "PR sync failed";
    if (isGithubOffline()) return "Queued for PR";
    return "Saving to PR…";
  }
  function badgeTitle(entry, href) {
    if (entry.error) return "GitHub: " + entry.error + " (edit the comment to retry)";
    if (entry.status === "pending" && isGithubOffline()) {
      return "GitHub is unreachable. This comment is saved and queued: it goes to your pending review once you're back online.";
    }
    return href;
  }
  // The badge is appended to a React-owned element, and React may re-insert its
  // own children after it, so CSS `order` keeps it last in the row.
  function decorateMessage(messageEl, entry) {
    if (!messageEl) return;
    var badge = messageEl.querySelector(":scope > .dif-gh-badge");
    setAttr(messageEl, "data-dif-gh", entry ? entry.status : null);
    if (!entry) { if (badge) badge.remove(); return; }
    if (!badge) {
      badge = document.createElement("a");
      badge.className = "dif-gh-badge";
      badge.target = "_blank";
      badge.rel = "noopener noreferrer";
      badge.addEventListener("click", function (event) { event.stopPropagation(); });
      messageEl.appendChild(badge);
    }
    var label = badgeLabel(entry);
    var html = GH_ICON + "<span>" + label + "</span>";
    if (badge.getAttribute("data-label") !== label) {
      badge.setAttribute("data-label", label);
      badge.innerHTML = html;
    }
    var href = entry.url || (github.pr && github.pr.url) || "";
    setAttr(badge, "href", href || null);
    setAttr(badge, "title", badgeTitle(entry, href));
  }
  // A thread's body lists the root message, then one wrapper per reply, then
  // (while open) the reply form.
  function messageElements(threadEl) {
    var body = Array.from(threadEl.children).filter(function (child) { return !child.classList.contains("dif-thread-badge"); })[1];
    if (!body) return [];
    return Array.from(body.children)
      .filter(function (child, idx) {
        var textarea = child.querySelector("textarea");
        return idx === 0 || !textarea || textarea.placeholder !== REPLY_PLACEHOLDER;
      })
      .map(function (child, idx) { return idx === 0 ? child : child.firstElementChild; });
  }
  function decorateThreads() {
    document.querySelectorAll('[id^="comment-thread-"]').forEach(function (threadEl) {
      var thread = threadsById[threadEl.id.slice("comment-thread-".length)];
      if (!thread || !Array.isArray(thread.messages)) return;
      var slots = messageElements(threadEl);
      thread.messages.forEach(function (message, idx) {
        decorateMessage(slots[idx], github.comments[message.id]);
      });
      var root = thread.messages[0] && github.comments[thread.messages[0].id];
      setAttr(threadEl, "data-dif-gh-thread", root ? root.status : null);
    });
  }
  function decorateAll() {
    decorateForms();
    decorateThreads();
  }

  var decorateTimer = null;
  new MutationObserver(function () {
    window.clearTimeout(decorateTimer);
    decorateTimer = window.setTimeout(decorateAll, 60);
  }).observe(document.documentElement, { childList: true, subtree: true });
  refreshDestinations();
  window.setInterval(refreshDestinations, 2000);
})();
