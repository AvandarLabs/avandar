"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  acceptSnapshot,
  createGate,
  original,
  snapshot,
} = require("./support/comment-gate.cjs");

test("overlapping saves keep a deletion relative to the latest fetched base", async () => {
  const gate = createGate();
  await gate.read(() =>
    Promise.resolve(
      Response.json({ version: 1, threads: JSON.parse(original).threads }),
    ),
  );
  let resolveFirst;
  const expected = JSON.parse(snapshot("local edit"));
  const first = gate.local(
    () =>
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    JSON.stringify({ ...expected, baseVersion: 1 }),
  );
  const external = JSON.parse(original);
  external.threads[0].messages.push({
    id: "new-reply",
    body: "new reply from another viewer",
  });
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 2, threads: external.threads })),
  );
  external.threads[0].messages[0].body = "local edit";
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(external), true, 3)),
    JSON.stringify({ ...expected, baseVersion: 2 }),
  );
  resolveFirst(new Response(null, { status: 502 }));
  await first;
  assert.strictEqual(gate.canReload(), false);
});

test("a same-base deletion reverses an outstanding addition and requires its absence", async () => {
  const gate = createGate();
  const base = { ...JSON.parse(original), baseVersion: 1 };
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 1, threads: base.threads })),
  );
  const withReply = JSON.parse(JSON.stringify(base));
  withReply.threads[0].messages.push({ id: "reply", body: "optimistic reply" });
  let finishAddition;
  const addition = gate.local(
    () =>
      new Promise((resolve) => {
        finishAddition = resolve;
      }),
    JSON.stringify(withReply),
  );
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(withReply), true, 3)),
    JSON.stringify(base),
  );
  finishAddition(acceptSnapshot(JSON.stringify(withReply), false, 2));
  await addition;
  assert.strictEqual(gate.canReload(), false);

  await gate.read(() =>
    Promise.resolve(Response.json({ version: 4, threads: base.threads })),
  );
  assert.strictEqual(gate.canReload(), true);
});

test("a concurrent external reply does not block confirmation of the locally edited message", async () => {
  const gate = createGate();
  await gate.read(() =>
    Promise.resolve(
      Response.json({ version: 1, threads: JSON.parse(original).threads }),
    ),
  );
  const expected = JSON.parse(snapshot("local edit"));
  expected.baseVersion = 1;
  const merged = JSON.parse(JSON.stringify(expected));
  merged.threads[0].messages.push({ id: "external", body: "external reply" });
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(merged), true, 2)),
    JSON.stringify(expected),
  );
  assert.strictEqual(gate.canReload(), true);
});

test("older versioned writes accounted for by the latest base do not pin their reply bodies", async () => {
  const gate = createGate();
  const base = { ...JSON.parse(original), baseVersion: 1 };
  base.threads[0].messages.push({ id: "reply", body: "original reply" });
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 1, threads: base.threads })),
  );
  const firstEdit = JSON.parse(JSON.stringify(base));
  firstEdit.threads[0].messages[1].body = "edited reply";
  let finishFirst;
  const first = gate.local(
    () =>
      new Promise((resolve) => {
        finishFirst = resolve;
      }),
    JSON.stringify(firstEdit),
  );
  const secondEdit = JSON.parse(JSON.stringify(firstEdit));
  secondEdit.threads[0].messages[0].body = "older root edit";
  let finishSecond;
  const second = gate.local(
    () =>
      new Promise((resolve) => {
        finishSecond = resolve;
      }),
    JSON.stringify(secondEdit),
  );
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 3, threads: secondEdit.threads })),
  );
  const latest = { ...JSON.parse(JSON.stringify(secondEdit)), baseVersion: 3 };
  latest.threads[0].messages[0].body = "latest root edit";
  const merged = JSON.parse(JSON.stringify(latest));
  merged.threads[0].messages[1].body = "external updated reply";
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(merged), true, 5)),
    JSON.stringify(latest),
  );
  finishFirst(acceptSnapshot(JSON.stringify(firstEdit), false, 2));
  finishSecond(acceptSnapshot(JSON.stringify(secondEdit), true, 3));
  await Promise.all([first, second]);
  assert.strictEqual(gate.canReload(), true);
});

test("a stale versioned merge cannot bring back an acknowledged deletion", async () => {
  const gate = createGate();
  const base = { ...JSON.parse(original), baseVersion: 1 };
  base.threads[0].messages.push({ id: "deleted", body: "delete this reply" });
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 1, threads: base.threads })),
  );
  const stale = JSON.parse(JSON.stringify(base));
  stale.threads[0].messages[0].body = "older root edit";
  let finishStale;
  const older = gate.local(
    () =>
      new Promise((resolve) => {
        finishStale = resolve;
      }),
    JSON.stringify(stale),
  );
  const deleted = { ...JSON.parse(original), baseVersion: 1 };
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(deleted), false, 2)),
    JSON.stringify(deleted),
  );
  const newer = { ...JSON.parse(snapshot("latest edit")), baseVersion: 2 };
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(newer), false, 3)),
    JSON.stringify(newer),
  );
  const merged = JSON.parse(JSON.stringify(newer));
  merged.threads[0].messages.push(stale.threads[0].messages[1]);
  finishStale(acceptSnapshot(JSON.stringify(merged), true, 4));
  await older;
  assert.strictEqual(gate.canReload(), false);

  newer.threads[0].messages.push({ id: "external", body: "unrelated reply" });
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 5, threads: newer.threads })),
  );
  assert.strictEqual(gate.canReload(), true);
});
