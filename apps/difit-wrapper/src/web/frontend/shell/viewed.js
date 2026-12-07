  // Synchronize difit user toggles with the shared viewed document.
  var viewedFiles = Object.create(null);
  var viewedStatus = null;
  var viewedSession = null;
  var viewedRevision = -1;
  var pushedViewed = Object.create(null);
  var pendingViewed = new Map();
  var autoViewedSeen = new Set();
  var postingViewed = false;

  window.difRecordViewedProjection = function (path, viewed) {
    if (viewed) {
      pushedViewed[path] = true;
      liveViewed[path] = true;
    } else {
      delete pushedViewed[path];
      delete liveViewed[path];
    }
  };
  function initViewedSync() { pushedViewed = Object.assign(Object.create(null), liveViewed); }
  function applyCanonicalViewed(state) {
    if (!state || (state.sessionId === viewedSession && state.revision < viewedRevision)) return;
    viewedStatus = state.status;
    viewedSession = state.sessionId;
    viewedRevision = state.revision;
    viewedFiles = Object.assign(Object.create(null), state.files);
    renderAll();
  }
  function fetchViewed() {
    fetch("/__wrap/viewed.json", { cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (state) {
        applyCanonicalViewed(state);
        pushViewedChanges();
      })
      .catch(function () { /* keep the last known state */ });
  }
  function drainViewedChanges() {
    if (postingViewed || !pendingViewed.size || (viewedStatus !== "ok" && viewedStatus !== "missing")) return;
    var entry = pendingViewed.entries().next().value;
    var path = entry[0], viewed = entry[1];
    postingViewed = true;
    fetch("/__wrap/viewed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: path, viewed: viewed }),
    }).then(function (response) {
      if (response.status === 400) return null;
      if (!response.ok) throw new Error("Saving viewed state failed");
      return response.json();
    }).then(function (state) {
      if (pendingViewed.get(path) === viewed) pendingViewed.delete(path);
      applyCanonicalViewed(state);
      postingViewed = false;
      drainViewedChanges();
    }).catch(function () {
      // Retain unsaved toggles and try again on the next poll.
      postingViewed = false;
    });
  }
  function pushViewedChanges() {
    if (viewedStatus !== "ok" && viewedStatus !== "missing") return;
    var before = pushedViewed;
    pushedViewed = Object.assign(Object.create(null), liveViewed);
    Object.keys(Object.assign(Object.create(null), before, liveViewed)).forEach(function (path) {
      var viewed = !!liveViewed[path];
      var entry = viewedFiles[path];
      if (viewed !== !!before[path] && (pendingViewed.has(path) || viewed !== !!(entry && entry.state === "VIEWED"))) {
        pendingViewed.set(path, viewed);
      }
    });
    Object.keys(autoViewed).forEach(function (path) {
      if (!autoViewedSeen.has(path) && !viewedFiles[path] && !pendingViewed.has(path)) pendingViewed.set(path, true);
      autoViewedSeen.add(path);
    });
    drainViewedChanges();
  }
