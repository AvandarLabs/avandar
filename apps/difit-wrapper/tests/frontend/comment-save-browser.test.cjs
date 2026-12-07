"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

function snapshot(body) {
  return JSON.stringify({
    threads: [
      { id: "pr-thread", messages: [{ id: "pr-id", body, author: "User" }] },
    ],
  });
}

const original = snapshot("draft for PR");

function browserWithRejectedPrSave(
  prThread = false,
  cache = null,
  versions = null,
) {
  const handlers = new Map();
  const writes = [];
  class Storage {
    values = new Map();
    get length() {
      return this.values.size;
    }
    key(index) {
      return [...this.values.keys()][index] ?? null;
    }
    getItem(key) {
      return this.values.get(key) ?? null;
    }
    setItem(key, value) {
      this.values.set(key, value);
    }
  }
  const localStorage = new Storage();
  if (cache) localStorage.setItem(cache.key, cache.value);
  const window = {
    localStorage,
    location: new URL("http://localhost:4500"),
    setTimeout() {},
    setInterval() {},
    async fetch(url, init) {
      if (!init || init.method !== "POST") {
        if (versions) {
          const base = new URL(url, window.location.href).searchParams.get(
            "base",
          );
          return Response.json({ version: versions[base], threads: [] });
        }
        if (prThread && url === "/__wrap/github.json") {
          return Response.json({
            available: true,
            comments: { "pr-id": { status: "draft" } },
          });
        }
        if (prThread && url === "/api/comments-json") {
          return Response.json({ version: 1, ...JSON.parse(original) });
        }
        return new Response(null, { status: 503 });
      }
      writes.push([
        init.headers?.get("X-Dif-Destination") ?? null,
        init.headers?.get("X-Dif-Pr-Messages") ?? null,
      ]);
      return new Response(null, { status: 502 });
    },
  };
  const navigator = {
    sendBeacon() {
      writes.push("beacon");
      return true;
    },
  };
  const document = {
    documentElement: { appendChild() {} },
    createElement() {
      return {};
    },
    addEventListener(type, listener) {
      handlers.set(type, listener);
    },
    querySelectorAll() {
      return [];
    },
  };
  const context = vm.createContext({
    window,
    navigator,
    document,
    Response,
    Headers,
    URL,
    Storage,
    queueMicrotask,
    MutationObserver: class {
      observe() {}
    },
  });
  const injected = [
    "comment-save.js",
    "destinations.js",
    "destinations-runtime.js",
  ]
    .map((name) => {
      const pathname = require("node:path").join(
        __dirname,
        "../../src/web/frontend/inject",
        name,
      );
      return fs.readFileSync(pathname, "utf8");
    })
    .join("\n");
  vm.runInContext(injected, context);
  function arm(
    text = "draft for PR",
    destination = "github",
    preview = false,
    editing = false,
  ) {
    const form = {
      closest: () => (prThread ? { id: "comment-thread-pr-thread" } : null),
      querySelector: (selector) =>
        selector.includes("submit")
          ? { textContent: editing ? "Save" : "Submit" }
          : preview
            ? null
            : { value: text },
      getAttribute: (attribute) =>
        attribute === "data-empty" ? String(!text.trim()) : destination,
    };
    if (preview && !editing && handlers.has("click")) {
      const previewForm = Object.assign({}, form, {
        querySelector: () => ({ value: text }),
      });
      handlers.get("click")({
        target: {
          closest: () => ({
            textContent: "Preview",
            closest: () => previewForm,
          }),
        },
      });
      handlers.get("submit")({ target: Object.assign(previewForm, form) });
      return;
    }
    handlers.get("submit")({
      target: {
        closest: () => (prThread ? { id: "comment-thread-pr-thread" } : null),
        querySelector: (selector) =>
          selector.includes("submit")
            ? { textContent: editing ? "Save" : "Submit" }
            : preview
              ? null
              : { value: text },
        getAttribute: (attribute) =>
          attribute === "data-empty" ? String(!text.trim()) : destination,
      },
    });
  }
  return { window, navigator, writes, arm, rawCache: localStorage.values };
}

test("the injected browser hooks keep an optimistic PR save out of untagged requests and the reload cache", async () => {
  const { window, navigator, writes, arm } = browserWithRejectedPrSave();
  const key = "difit-storage-v1/repo/scope";
  const local = {
    id: "local",
    messages: [{ id: "local", body: "older local message", author: "User" }],
  };
  window.localStorage.setItem(
    key,
    JSON.stringify({ threads: [local], viewedFiles: ["a.rs"] }),
  );
  arm();
  await Promise.resolve();
  const body = JSON.stringify({
    threads: [local, ...JSON.parse(original).threads],
    viewedFiles: ["a.rs"],
  });
  window.localStorage.setItem(key, body);
  assert.deepStrictEqual(JSON.parse(window.localStorage.getItem(key)), {
    threads: [],
    viewedFiles: ["a.rs"],
  });
  const init = { method: "POST", body };
  assert.strictEqual((await window.fetch("/api/comments", init)).status, 502);
  assert.strictEqual(navigator.sendBeacon("/api/comments", body), false);
  assert.strictEqual((await window.fetch("/api/comments", init)).status, 502);
  assert.deepStrictEqual(writes, [
    ["github", "pr-id"],
    ["github", "pr-id"],
  ]);
});

test("startup cannot bootstrap a server-seeded PR comment from the browser cache", () => {
  const { window } = browserWithRejectedPrSave();
  const key = "difit-storage-v1/repo/scope";
  const authoritativelySeeded = JSON.stringify({
    threads: JSON.parse(original).threads,
    viewedFiles: ["a.rs"],
  });
  window.localStorage.setItem(key, authoritativelySeeded);
  assert.deepStrictEqual(JSON.parse(window.localStorage.getItem(key)), {
    threads: [],
    viewedFiles: ["a.rs"],
  });
});

test("an empty PR submission cannot tag the next local comment", async () => {
  const { window, writes, arm } = browserWithRejectedPrSave();
  arm("   ");
  await Promise.resolve();
  arm("this goes to the TUI", "local");
  const body = snapshot("this goes to the TUI");
  window.localStorage.setItem("difit-storage-v1/repo/scope", body);
  await window.fetch("/api/comments", { method: "POST", body });
  assert.deepStrictEqual(writes, [[null, null]]);
});

test("a PR suggestion submitted from the populated preview is tagged without a textarea", async () => {
  const { window, writes, arm } = browserWithRejectedPrSave();
  arm("draft for PR", "github", true);
  await Promise.resolve();
  window.localStorage.setItem("difit-storage-v1/repo/scope", original);
  await window.fetch("/api/comments", { method: "POST", body: original });
  assert.deepStrictEqual(writes, [["github", "pr-id"]]);
});

test("saving an existing PR comment in Preview keeps its existing destination", async () => {
  const { window, writes, arm } = browserWithRejectedPrSave(true);
  await new Promise(setImmediate);
  const key = "difit-storage-v1/repo/scope";
  window.localStorage.setItem(key, original);
  arm("changed suggestion", "local", true, true);
  const body = snapshot("changed suggestion");
  window.localStorage.setItem(key, body);
  await window.fetch("/api/comments", { method: "POST", body });
  assert.deepStrictEqual(writes, [[null, null]]);
});

test("a coalesced startup POST carries every submitted PR destination", async () => {
  const { window, writes, arm } = browserWithRejectedPrSave();
  const key = "difit-storage-v1/repo/scope";
  arm("draft for PR");
  window.localStorage.setItem(key, original);
  arm("second draft");
  const request = JSON.parse(original);
  request.threads.push({
    id: "pr-second",
    messages: [{ id: "pr-second", body: "second draft", author: "User" }],
  });
  const body = JSON.stringify(request);
  window.localStorage.setItem(key, body);
  await window.fetch("/api/comments", { method: "POST", body });
  assert.deepStrictEqual(writes, [["github", "pr-id,pr-second"]]);
});

test("a server refresh during Preview cannot consume the intended PR destination", async () => {
  const { window, writes, arm } = browserWithRejectedPrSave();
  const key = "difit-storage-v1/repo/scope";
  arm("draft for PR", "github", true);
  const unrelated = {
    id: "existing-pr",
    messages: [{ id: "existing-pr", body: "older comment", author: "User" }],
  };
  window.localStorage.setItem(key, JSON.stringify({ threads: [unrelated] }));
  const body = JSON.stringify({
    threads: [unrelated, ...JSON.parse(original).threads],
  });
  window.localStorage.setItem(key, body);
  await window.fetch("/api/comments", { method: "POST", body });
  assert.deepStrictEqual(writes, [["github", "pr-id"]]);
});

test("loading the wrapper scrubs inactive legacy cache keys on disk", () => {
  const cache = { key: "difit-storage-v1/old/key", value: original };
  const { rawCache } = browserWithRejectedPrSave(false, cache);
  assert.deepStrictEqual(JSON.parse(rawCache.get(cache.key)).threads, []);
});

test("a cached beforeunload beacon cannot bypass the wrapper's comment gate", () => {
  const { navigator, writes } = browserWithRejectedPrSave();
  assert.strictEqual(navigator.sendBeacon("/api/comments", original), false);
  assert.deepStrictEqual(writes, []);
  assert.strictEqual(navigator.sendBeacon("/other", original), true);
});

test("independent in-frame comparisons retain independent comment versions", async () => {
  const { window } = browserWithRejectedPrSave(false, null, {
    old: 12,
    new: 0,
  });
  const old = await window.fetch("/api/comments-json?base=old", {});
  assert.strictEqual((await old.json()).version, 12);
  const fresh = await window.fetch("/api/comments-json?base=new", {});
  assert.strictEqual(fresh.ok, true);
  assert.strictEqual((await fresh.json()).version, 0);
});
