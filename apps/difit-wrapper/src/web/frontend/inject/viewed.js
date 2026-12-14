// dif web shell: canonical viewed.json -> difit. Concatenated after inject.js
// into the one injected script; it has its own scope.
(function () {
  "use strict";
  // ===== Applying viewed.json to difit =====
  // The shell serves canonical viewed state at `/__wrap/viewed.json` with a
  // revision that grows on every change dif sees. On a new revision this marks
  // VIEWED files viewed in difit's own storage (by difit's diff hash) and
  // unmarks every other file, then reloads this frame once no comment draft is
  // open. The shell posts difit-side changes only when they differ from
  // viewed.json, so the writes made here are never posted back.
  //
  // difit's storage (per origin; each review has its own origin):
  //   - `difit-viewed-index-v1/<repositoryId>`: { version: 1, entries: [{
  //     filePath, diffContentHash, hashVersion: 1, viewedAt }] }.
  //   - `difit-storage-v1/<repositoryId>/<comparison>`: per-comparison data
  //     whose `viewedFiles` list also marks files viewed.
  // Each frame keeps the hashes sent alongside its own ordinary diff response.
  var INDEX_PREFIX = "difit-viewed-index-v1/";
  var CONTEXT_PREFIX = "difit-storage-v1/";
  var APPLIED_KEY = "dif-viewed-applied";
  var requestedDiff = 0;
  var projection = null;
  var applied = null;

  var nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && (input.url || input.href)) || "";
    var parsed;
    try { parsed = new URL(url, window.location.href); }
    catch (err) { return nativeFetch(input, init); }
    if (parsed.origin !== window.location.origin || parsed.pathname !== "/api/diff") {
      return nativeFetch(input, init);
    }
    var sequence = ++requestedDiff;
    var headers = new Headers((init && init.headers) || (input && input.headers));
    headers.set("X-Dif-Viewed-Frame", "1");
    return nativeFetch(input, Object.assign({}, init, { headers: headers })).then(function (response) {
      if (response.ok) observeDiffJson(response, sequence);
      return response;
    });
  };

  function observeDiffJson(response, sequence) {
    var json = response.json.bind(response);
    response.json = function () {
      return json().then(function (diff) {
        // difit ignores a diff response superseded by a newer request.
        if (sequence !== requestedDiff) return diff;
        if (!diff.repositoryId || !Array.isArray(diff.difViewedProjection)) {
          projection = null;
          return diff;
        }
        var signature = JSON.stringify([diff.repositoryId, diff.difViewedProjection]);
        if (!projection || projection.signature !== signature) {
          projection = { repositoryId: diff.repositoryId, files: diff.difViewedProjection, signature: signature };
        }
        return diff;
      });
    };
  }

  // Update the same-origin shell before its storage event fires. The shell's
  // storage event handler can then publish user toggles only.
  function noteProjection(path, viewed) {
    try { window.parent.difRecordViewedProjection(path, viewed); }
    catch (err) { /* no parent shell */ }
  }

  function readJson(key) {
    try { return JSON.parse(window.localStorage.getItem(key) || "null"); } catch (err) { return null; }
  }
  function writeJson(key, value) {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
  function keysWithPrefix(prefix) {
    return Object.keys(window.localStorage).filter(function (key) {
      return key.lastIndexOf(prefix, 0) === 0;
    });
  }

  function markViewed(repositoryId, path, hash) {
    var key = INDEX_PREFIX + repositoryId;
    var index = readJson(key) || { version: 1, entries: [] };
    if (!Array.isArray(index.entries)) index.entries = [];
    var present = index.entries.some(function (entry) {
      return entry.filePath === path && entry.diffContentHash === hash;
    });
    if (present) return false;
    index.entries.push({ filePath: path, diffContentHash: hash, hashVersion: 1, viewedAt: new Date().toISOString() });
    index.lastModifiedAt = new Date().toISOString();
    writeJson(key, index);
    noteProjection(path, true);
    return true;
  }

  function unmarkViewed(repositoryId, path) {
    var changed = false;
    keysWithPrefix(INDEX_PREFIX + repositoryId).forEach(function (key) {
      var index = readJson(key);
      if (!index || !Array.isArray(index.entries)) return;
      var kept = index.entries.filter(function (entry) { return entry.filePath !== path; });
      if (kept.length === index.entries.length) return;
      index.entries = kept;
      writeJson(key, index);
      noteProjection(path, false);
      changed = true;
    });
    keysWithPrefix(CONTEXT_PREFIX + repositoryId + "/").forEach(function (key) {
      var context = readJson(key);
      if (!context || !Array.isArray(context.viewedFiles)) return;
      var kept = context.viewedFiles.filter(function (viewedFile) { return viewedFile.filePath !== path; });
      if (kept.length === context.viewedFiles.length) return;
      context.viewedFiles = kept;
      writeJson(key, context);
      changed = true;
    });
    return changed;
  }

  function isApplied(state, diff) {
    if (!applied || applied.diff !== diff || applied.session !== state.sessionId) return false;
    return applied.revision >= state.revision;
  }

  // Serialize the storage changes and the watermark across same-origin tabs.
  function apply(state, diff, startedSession) {
    if (!state || (state.status !== "ok" && state.status !== "missing")) return;
    var commit = function () {
      if (diff !== projection || isApplied(state, diff)) return;
      var latest = readJson(APPLIED_KEY);
      if (latest && latest.session !== startedSession && latest.session !== state.sessionId) return;
      if (latest && latest.session === state.sessionId && latest.revision > state.revision) return;
      var files = state.files || {};
      var changed = false;
      diff.files.forEach(function (file) {
        var path = file[0];
        var entry = Object.hasOwn(files, path) ? files[path] : null;
        var updated = entry && entry.state === "VIEWED"
          ? markViewed(diff.repositoryId, path, file[1])
          : unmarkViewed(diff.repositoryId, path);
        changed = changed || updated;
      });
      applied = { diff: diff, session: state.sessionId, revision: state.revision };
      if (!latest || latest.session !== state.sessionId || latest.revision !== state.revision) {
        writeJson(APPLIED_KEY, { session: state.sessionId, revision: state.revision });
      }
      if (changed) window.difReloadWhenCommentsSafe();
    };
    var locks = window.navigator && window.navigator.locks;
    return locks ? locks.request(APPLIED_KEY, commit) : commit();
  }

  function poll() {
    var diff = projection;
    if (!diff) return;
    // An in-flight response cannot claim the watermark after another
    // wrapper has advanced it to a different session.
    var latest = readJson(APPLIED_KEY);
    var startedSession = latest && latest.session;
    nativeFetch("/__wrap/viewed.json", { cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (state) { return apply(state, diff, startedSession); })
      .catch(function () { /* the next poll retries */ });
  }
  poll();
  window.setInterval(poll, 2000);
})();
