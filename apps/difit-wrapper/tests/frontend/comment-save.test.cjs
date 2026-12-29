"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  acceptSnapshot,
  createGate,
  original,
  snapshot,
} = require("./support/comment-gate.cjs");

test("a failed tagged save is retried before a later untagged snapshot", async () => {
  const gate = createGate();
  const calls = [];
  const reject = { ok: false };
  const success = acceptSnapshot(original);
  const sendPr = async () => {
    calls.push("tagged PR save");
    return calls.length === 1 ? reject : success;
  };
  assert.strictEqual(await gate.pr(sendPr, original), reject);
  assert.strictEqual(gate.canReload(), false);
  const response = await gate.local(async () => {
    calls.push("untagged snapshot");
    return success;
  }, original);
  assert.strictEqual(response, success);
  assert.deepStrictEqual(calls, [
    "tagged PR save",
    "tagged PR save",
    "untagged snapshot",
  ]);
  assert.strictEqual(gate.canReload(), true);
});

test("a beacon or an untagged save cannot overtake a rejected PR save", async () => {
  const gate = createGate();
  const reject = { ok: false };
  const tagged = gate.pr(async () => reject, original);
  assert.strictEqual(gate.canReload(), false);
  const local = gate.local(
    async () => assert.fail("the untagged snapshot leaked"),
    original,
  );
  assert.strictEqual(await tagged, reject);
  assert.strictEqual(await local, reject);
  assert.strictEqual(gate.canReload(), false);
});

test("a changed or removed optimistic PR comment is never submitted without its tag", async () => {
  const gate = createGate();
  let attempts = 0;
  await gate.pr(async () => {
    attempts += 1;
    return { ok: false };
  }, original);
  const local = async () => assert.fail("the untagged snapshot leaked");
  assert.strictEqual(
    (await gate.local(local, snapshot("changed"))).status,
    409,
  );
  assert.strictEqual((await gate.local(local, '{"threads":[]}')).status, 409);
  assert.strictEqual(attempts, 1);
  assert.strictEqual(gate.canReload(), false);
});

test("an automatic reload waits for optimistic local and PR saves", async () => {
  const gate = createGate();
  let finish;
  const saving = gate.local(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    original,
  );
  assert.strictEqual(gate.canReload(), false);
  finish({ ok: false });
  await saving;
  assert.strictEqual(gate.canReload(), false);
  await gate.local(() => Promise.resolve(acceptSnapshot(original)), original);
  assert.strictEqual(gate.canReload(), true);

  await gate.pr(() => Promise.resolve({ ok: false }), original);
  assert.strictEqual(gate.canReload(), false);
});

test("a successful newer snapshot cannot release the reload guard while an older save is in flight", async () => {
  const gate = createGate();
  let finish;
  const older = gate.local(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    original,
  );
  await gate.local(() => Promise.resolve(acceptSnapshot(original)), original);
  assert.strictEqual(gate.canReload(), false);
  finish(acceptSnapshot(original));
  await older;
  assert.strictEqual(gate.canReload(), true);
});

test("a successful PR snapshot can confirm the previously failed local snapshot", async () => {
  const gate = createGate();
  await gate.local(() => Promise.resolve({ ok: false }), original);
  assert.strictEqual(gate.canReload(), false);
  const tagged = JSON.parse(original);
  tagged.threads.push({
    id: "new-pr",
    messages: [{ id: "new-pr", body: "explicitly tagged" }],
  });
  const body = JSON.stringify(tagged);
  await gate.pr(() => Promise.resolve(acceptSnapshot(body)), body, ["new-pr"]);
  assert.strictEqual(gate.canReload(), true);
});

test("an older success cannot confirm a failed deletion", async () => {
  const gate = createGate();
  let resolveOlder;
  const older = gate.local(
    () =>
      new Promise((resolve) => {
        resolveOlder = resolve;
      }),
    original,
  );
  const deleted = '{"threads":[]}';
  await gate.local(
    () => Promise.resolve(new Response(null, { status: 502 })),
    deleted,
  );
  resolveOlder(acceptSnapshot(original));
  await older;
  assert.strictEqual(gate.canReload(), false);
});

test("a merged save cannot confirm a deletion that difit retained", async () => {
  const gate = createGate();
  const deleted = '{"threads":[]}';
  await gate.local(
    () => Promise.resolve(acceptSnapshot(original, true)),
    deleted,
  );
  assert.strictEqual(gate.canReload(), false);
  await gate.local(
    () => Promise.resolve(acceptSnapshot(deleted, false, 2)),
    deleted,
  );
  assert.strictEqual(gate.canReload(), true);
});

test("a newer server version that resurrects a reply keeps the reload guard closed", async () => {
  const gate = createGate();
  let finish;
  const older = gate.local(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    original,
  );
  const deleted = '{"threads":[]}';
  await gate.local(
    () => Promise.resolve(acceptSnapshot(deleted, false, 2)),
    deleted,
  );
  finish(acceptSnapshot(original, true, 3));
  await older;
  assert.strictEqual(gate.canReload(), false);
});

test("an older acknowledgment arriving last cannot undo a confirmed newer deletion", async () => {
  const gate = createGate();
  let finish;
  const older = gate.local(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    original,
  );
  const deleted = '{"threads":[]}';
  await gate.local(
    () => Promise.resolve(acceptSnapshot(deleted, false, 2)),
    deleted,
  );
  finish(acceptSnapshot(original, false, 1));
  await older;
  assert.strictEqual(gate.canReload(), true);
});

test("a stale lower-version response is never reapplied by difit", async () => {
  const gate = createGate();
  let finish;
  const older = gate.local(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    original,
  );
  const deleted = '{"threads":[]}';
  await gate.local(
    () => Promise.resolve(acceptSnapshot(deleted, false, 2)),
    deleted,
  );
  finish(acceptSnapshot(original, true, 1));
  assert.strictEqual((await older).ok, false);
  assert.strictEqual(gate.canReload(), true);
});

test("identical same-version acknowledgments retain explicit PR evidence", async () => {
  const gate = createGate();
  let finish;
  const older = gate.local(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    original,
  );
  const tagged = JSON.parse(original);
  tagged.threads.push({
    id: "new-pr",
    messages: [{ id: "new-pr", body: "explicitly tagged" }],
  });
  const body = JSON.stringify(tagged);
  await gate.pr(() => Promise.resolve(acceptSnapshot(body, false, 2)), body, [
    "new-pr",
  ]);
  finish(acceptSnapshot(body, false, 2));
  await older;
  assert.strictEqual(gate.canReload(), true);
});

test("an acknowledgment missing a tagged message keeps its PR save pending", async () => {
  const gate = createGate();
  const response = await gate.pr(
    () => Promise.resolve(acceptSnapshot('{"threads":[]}', true)),
    original,
    ["pr-id"],
  );
  assert.strictEqual(response.ok, false);
  assert.strictEqual(gate.canReload(), false);
});

test("an unknown baseline requires acknowledgment at the submitted anchor", async () => {
  const gate = createGate();
  const expected = JSON.parse(original);
  expected.threads[0].filePath = "new.rs";
  const stale = JSON.parse(original);
  stale.threads[0].filePath = "old.rs";
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(stale), true)),
    JSON.stringify(expected),
  );
  assert.strictEqual(gate.canReload(), false);
});
