"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  acceptSnapshot,
  createGate,
  original,
  snapshot,
} = require("./support/comment-gate.cjs");

test("a watch read raises the floor for subsequent write acknowledgments", async () => {
  const gate = createGate();
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 12, threads: [] })),
  );
  const stale = await gate.local(
    () => Promise.resolve(acceptSnapshot(original, true, 11)),
    original,
  );
  assert.strictEqual(stale.ok, false);
});

test("a committed PR save with an older acknowledgment stops blocking later saves", async () => {
  const gate = createGate();
  let resolvePr;
  const older = gate.pr(
    () =>
      new Promise((resolve) => {
        resolvePr = resolve;
      }),
    original,
    ["pr-id"],
  );
  await Promise.resolve();
  await gate.read(() =>
    Promise.resolve(
      Response.json({ version: 12, threads: JSON.parse(original).threads }),
    ),
  );
  resolvePr(acceptSnapshot(original, true, 11));
  assert.strictEqual((await older).ok, false);
  let sent = false;
  await gate.local(() => {
    sent = true;
    return Promise.resolve(acceptSnapshot(original, false, 13));
  }, original);
  assert.strictEqual(sent, true);
});

test("a PR addition acknowledged before a subsequent deletion cannot satisfy it", async () => {
  const gate = createGate();
  await gate.pr(
    () => Promise.resolve(acceptSnapshot(original, false, 2)),
    original,
    ["pr-id"],
  );
  await gate.local(
    () => Promise.resolve(new Response(null, { status: 502 })),
    '{"threads":[]}',
  );
  assert.strictEqual(gate.canReload(), false);
});

test("difit cannot consume an old response body after it has consumed a newer watch body", async () => {
  const gate = createGate();
  const stale = await gate.local(
    () => Promise.resolve(acceptSnapshot(original, true, 11)),
    original,
  );
  const current = await gate.read(() =>
    Promise.resolve(Response.json({ version: 12, threads: [] })),
  );
  assert.strictEqual((await current.json()).version, 12);
  await assert.rejects(stale.json(), /stale/i);
});

test("a newer watch snapshot retains explicit evidence of a previously acknowledged PR addition", async () => {
  const gate = createGate();
  let resolveLocal;
  const stillSaving = gate.local(
    () =>
      new Promise((resolve) => {
        resolveLocal = resolve;
      }),
    original,
  );
  const tagged = JSON.parse(original);
  tagged.threads.push({
    id: "new-pr",
    messages: [{ id: "new-pr", body: "explicitly tagged" }],
  });
  const body = JSON.stringify(tagged);
  let resolvePr;
  const save = gate.pr(
    () =>
      new Promise((resolve) => {
        resolvePr = resolve;
      }),
    body,
    ["new-pr"],
  );
  await Promise.resolve();
  resolvePr(acceptSnapshot(body, false, 2));
  await save;
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 3, threads: tagged.threads })),
  );
  resolveLocal(new Response(null, { status: 502 }));
  await stillSaving;
  assert.strictEqual(gate.canReload(), true);
});
