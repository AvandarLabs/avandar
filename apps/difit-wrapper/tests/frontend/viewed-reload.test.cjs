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
