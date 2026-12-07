"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

test("a second tab's viewed update waits for drafts and outstanding saves", () => {
  const listeners = {};
  const timers = [];
  let reloads = 0;
  let pending = true;
  let draft = true;
  const window = {
    location: {
      reload: () => {
        reloads += 1;
      },
    },
    addEventListener: (name, handler) => {
      listeners[name] = handler;
    },
    setTimeout: (callback) => timers.push(callback),
    clearTimeout() {},
    setInterval() {},
    difCommentWritesPending: () => pending,
  };
  const document = {
    addEventListener() {},
    querySelector: () => (draft ? {} : null),
    querySelectorAll: () => [],
  };
  const script = fs.readFileSync(
    path.join(__dirname, "../../src/web/frontend/inject.js"),
    "utf8",
  );
  vm.runInNewContext(script, { window, document, navigator: {} });
  listeners.storage({ key: "difit-viewed-index-v1/repo" });
  timers.shift()();
  assert.strictEqual(reloads, 0);
  draft = false;
  timers.shift()();
  assert.strictEqual(reloads, 0);
  pending = false;
  timers.shift()();
  assert.strictEqual(reloads, 1);
});

test("a delayed viewed poll cannot replace a newer applied revision", async () => {
  const key = "dif-viewed-applied";
  const stored = new Map([
    [
      key,
      JSON.stringify({
        session: "review",
        revision: 3,
        query: "ignoreWhitespace=true",
      }),
    ],
  ]);
  const window = {
    localStorage: {
      getItem: (name) => stored.get(name),
      setItem: (name, value) => stored.set(name, value),
    },
    fetch: async (url) =>
      Response.json(
        url.startsWith("/api/diff")
          ? { repositoryId: "repo", files: [] }
          : { sessionId: "review", revision: 2, status: "ok", files: {} },
      ),
    setInterval() {},
  };
  vm.runInNewContext(
    fs.readFileSync(
      path.join(__dirname, "../../src/web/frontend/inject/viewed.js"),
      "utf8",
    ),
    { window },
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(JSON.parse(stored.get(key)).revision, 3);
});
