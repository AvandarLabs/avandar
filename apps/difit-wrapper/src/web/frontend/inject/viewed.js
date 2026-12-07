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
  // The hash is SHA-256 over the file's path, status, and hunks, from the same
  // `/api/diff` query difit itself made.
  var INDEX_PREFIX = "difit-viewed-index-v1/";
  var CONTEXT_PREFIX = "difit-storage-v1/";
  var APPLIED_KEY = "dif-viewed-applied";
  var lastDiffQuery = "ignoreWhitespace=true";
  var applying = false;
  var reloadPending = false;

  var nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    try {
      var parsed = new URL(url, window.location.href);
      if (parsed.pathname === "/api/diff") lastDiffQuery = parsed.search.replace(/^\?/, "");
    } catch (err) { /* not a URL we care about */ }
    return nativeFetch(input, init);
  };

  // Tell the same-origin shell before changing difit's storage. The shell's
  // storage event handler can then publish user toggles only.
  function noteProjection(path, viewed) {
    try { window.parent.difRecordViewedProjection(path, viewed); }
    catch (err) { /* no parent shell */ }
  }

  function readJson(key) {
    try { return JSON.parse(window.localStorage.getItem(key) || "null"); } catch (err) { return null; }
  }
  function writeJson(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* quota */ }
  }
  function keysWithPrefix(prefix) {
    return Object.keys(window.localStorage).filter(function (key) {
      return key.lastIndexOf(prefix, 0) === 0;
    });
  }

  // difit's per-file diff text, hashed with SHA-256 (hex).
  function diffText(file) {
    var chunks = (file.chunks || []).map(function (chunk) {
      var lines = (chunk.lines || [])
        .filter(function (line) { return line.type !== "hunk" && line.type !== "header"; })
        .map(function (line) { return line.type + ":" + line.content; })
        .join("\n");
      return chunk.header + "\n" + lines;
    }).join("\n\n");
    return file.path + "\n" + file.status + "\n" + chunks;
  }
  function sha256(text) {
    return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (digestBuffer) {
      return Array.from(new Uint8Array(digestBuffer))
        .map(function (byteValue) { return byteValue.toString(16).padStart(2, "0"); })
        .join("");
    });
  }

  // The full, unfiltered diff (no referrer, so the shell does not narrow it to
  // this frame's group).
  function fetchFullDiff() {
    return nativeFetch("/api/diff?" + lastDiffQuery, { cache: "no-store", referrerPolicy: "no-referrer" })
      .then(function (response) {
        return response.ok ? response.json() : Promise.reject(new Error("diff " + response.status));
      });
  }

  function markViewed(repositoryId, file) {
    return sha256(diffText(file)).then(function (hash) {
      var key = INDEX_PREFIX + repositoryId;
      var index = readJson(key) || { version: 1, entries: [] };
      if (!Array.isArray(index.entries)) index.entries = [];
      var present = index.entries.some(function (entry) {
        return entry.filePath === file.path && entry.diffContentHash === hash;
      });
      if (present) return false;
      index.entries.push({ filePath: file.path, diffContentHash: hash, hashVersion: 1, viewedAt: new Date().toISOString() });
      index.lastModifiedAt = new Date().toISOString();
      noteProjection(file.path, true);
      writeJson(key, index);
      return true;
    });
  }

  function unmarkViewed(repositoryId, path) {
    var changed = false;
    keysWithPrefix(INDEX_PREFIX + repositoryId).forEach(function (key) {
      var index = readJson(key);
      if (!index || !Array.isArray(index.entries)) return;
      var kept = index.entries.filter(function (entry) { return entry.filePath !== path; });
      if (kept.length === index.entries.length) return;
      index.entries = kept;
      noteProjection(path, false);
      writeJson(key, index);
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

  // A comment being typed would be lost by a reload, so wait for it.
  function hasDraft() {
    return Array.from(document.querySelectorAll("form textarea")).some(function (textarea) {
      return textarea.value.trim() !== "";
    });
  }
  function reloadWhenSafe() {
    if (reloadPending) return;
    reloadPending = true;
    (function attempt() {
      if (hasDraft()) { window.setTimeout(attempt, 2000); return; }
      window.location.reload();
    })();
  }

  function alreadyApplied(state) {
    var applied = readJson(APPLIED_KEY);
    return !!applied && applied.session === state.sessionId && applied.revision === state.revision && applied.query === lastDiffQuery;
  }

  function apply(state) {
    if (applying || !state || (state.status !== "ok" && state.status !== "missing")) return;
    if (alreadyApplied(state)) return;
    var files = state.files || {};
    var query = lastDiffQuery;
    applying = true;
    fetchFullDiff().then(function (diff) {
      var repositoryId = diff.repositoryId;
      if (!repositoryId || query !== lastDiffQuery) return null;
      var steps = (diff.files || []).map(function (file) {
        var entry = Object.hasOwn(files, file.path) ? files[file.path] : null;
        return entry && entry.state === "VIEWED"
          ? markViewed(repositoryId, file)
          : Promise.resolve(unmarkViewed(repositoryId, file.path));
      });
      return Promise.all(steps).then(function (results) {
        writeJson(APPLIED_KEY, { session: state.sessionId, revision: state.revision, query: query });
        if (results.some(Boolean)) reloadWhenSafe();
      });
    }).catch(function () { /* retry on the next poll */ })
      .then(function () { applying = false; });
  }

  function poll() {
    nativeFetch("/__wrap/viewed.json", { cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(apply)
      .catch(function () { /* the next poll retries */ });
  }
  poll();
  window.setInterval(poll, 2000);
})();
