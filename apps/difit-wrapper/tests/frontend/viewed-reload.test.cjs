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
  const storage = new Map();
  const olderState = deferred();
  const first = viewedFrame(storage, "a.rs");
  const second = viewedFrame(storage, "a.rs");
  await first.select();
  await second.select();
  const delayedPoll = first.poll(olderState.promise);
  await second.poll(viewedState(4, []));
  olderState.resolve(viewedState(3, ["a.rs"]));
  await delayedPoll;
  assert.deepEqual(viewedPaths(storage), []);
});

test("a newer projection commits after an older frame while waiting for the storage lock", async () => {
  const storage = new Map();
  let waitingCommit;
  const locks = {
    request: (_key, commit) => {
      waitingCommit = commit;
    },
  };
  const newer = viewedFrame(storage, "a.rs", locks);
  const older = viewedFrame(storage, "a.rs");
  await newer.select();
  await older.select();
  await newer.poll(viewedState(4, []));
  await older.poll(viewedState(3, ["a.rs"]));
  assert.deepEqual(viewedPaths(storage), ["a.rs"]);
  waitingCommit();
  assert.deepEqual(viewedPaths(storage), []);
});

test("new diff content applies without a canonical Viewed edit", async () => {
  const storage = new Map();
  const frame = viewedFrame(storage, "first.rs");
  const state = viewedState(4, ["first.rs", "late.rs"]);
  await frame.select();
  await frame.poll(state);
  await frame.select("late.rs");
  await frame.poll(state);
  assert.deepEqual(viewedPaths(storage), ["first.rs", "late.rs"]);
  assert.equal(frame.diffReads(), 2);
});

test("switching diffs while a Viewed poll is in flight discards the old projection", async () => {
  const storage = new Map();
  const frame = viewedFrame(storage, "a.rs");
  const pending = deferred();
  await frame.select();
  const previous = frame.poll(pending.promise);
  await frame.select("b.rs");
  pending.resolve(viewedState(3, ["a.rs", "b.rs"]));
  await previous;
  assert.deepEqual(viewedPaths(storage), []);
  await frame.poll(viewedState(3, ["a.rs", "b.rs"]));
  assert.deepEqual(viewedPaths(storage), ["b.rs"]);
});

test("frames with the same implicit query project the comparison each was served", async () => {
  const storage = new Map();
  const first = viewedFrame(storage, "a.rs");
  const second = viewedFrame(storage, "b.rs");
  const state = viewedState(4, ["a.rs", "b.rs"]);
  await first.select();
  await second.select();
  for (let count = 0; count < 20; count += 1) {
    await second.select("b-" + count + ".rs");
  }
  await second.select("b.rs");
  await first.poll(state);
  await second.poll(state);
  assert.deepEqual(viewedPaths(storage), ["a.rs", "b.rs"]);
  assert.equal(first.diffReads(), 1);
  assert.equal(second.diffReads(), 22);
});

test("a superseded diff that difit will discard cannot change the frame projection", async () => {
  const storage = new Map();
  const frame = viewedFrame(storage, "initial.rs");
  const superseded = deferred();
  const latest = deferred();
  await frame.select();
  const first = frame.select(superseded.promise);
  const second = frame.select(latest.promise);
  superseded.resolve("superseded.rs");
  await first;
  await frame.poll(viewedState(4, ["initial.rs", "superseded.rs"]));
  assert.deepEqual(viewedPaths(storage), ["initial.rs"]);
  latest.resolve("latest.rs");
  await second;
});

test("a prior wrapper's delayed Viewed poll cannot write after restart", async () => {
  const storage = new Map();
  const older = viewedFrame(storage, "a.rs");
  const newer = viewedFrame(storage, "a.rs");
  await older.select();
  await newer.select();
  await older.poll(viewedState(4, []));
  const pending = deferred();
  const previous = older.poll(pending.promise);
  await newer.poll({ ...viewedState(1, []), sessionId: "restarted" });
  pending.resolve(viewedState(5, ["a.rs"]));
  await previous;
  await newer.poll({ ...viewedState(1, []), sessionId: "restarted" });
  assert.deepEqual(viewedPaths(storage), []);
});

function viewedState(revision, paths) {
  return {
    sessionId: "review",
    revision,
    status: "ok",
    files: Object.fromEntries(paths.map((name) => [name, { state: "VIEWED" }])),
  };
}

function viewedPaths(storage) {
  const index = JSON.parse(storage.get("difit-viewed-index-v1/repo") || "{}");
  return (index.entries || []).map((entry) => entry.filePath).sort();
}

function deferred() {
  let resolve;
  const promise = new Promise((callback) => {
    resolve = callback;
  });
  return { promise, resolve };
}

function storageForFrame(storage) {
  return new Proxy(
    {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
    {
      ownKeys: () => [...storage.keys()],
      getOwnPropertyDescriptor: () => ({
        enumerable: true,
        configurable: true,
      }),
    },
  );
}

function viewedFrame(storage, initialFile, locks) {
  let interval;
  let diffReads = 0;
  let currentFile = initialFile;
  let nextState;
  const window = {
    location: new URL("http://localhost/"),
    navigator: { locks },
    localStorage: storageForFrame(storage),
    fetch: async (url, init) => {
      if (url.startsWith("/api/diff")) {
        assert.equal(init.headers.get("X-Dif-Viewed-Frame"), "1");
        diffReads += 1;
        const file = await currentFile;
        return Response.json({
          repositoryId: "repo",
          difViewedProjection: [[file, file + "-hash"]],
        });
      }
      return Response.json(await nextState);
    },
    setInterval: (callback) => {
      interval = callback;
    },
    difReloadWhenCommentsSafe() {},
  };
  vm.runInNewContext(
    fs.readFileSync(
      path.join(__dirname, "../../src/web/frontend/inject/viewed.js"),
      "utf8",
    ),
    { window, Headers, URL },
  );
  return {
    select: (file = initialFile) => {
      currentFile = file;
      return window
        .fetch("/api/diff?ignoreWhitespace=true")
        .then((response) => response.json());
    },
    poll: (state) => {
      nextState = state;
      interval();
      return new Promise((resolve) => setImmediate(resolve));
    },
    diffReads: () => diffReads,
  };
}
