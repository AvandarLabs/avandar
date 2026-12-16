"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  acceptSnapshot,
  createGate,
  original,
  snapshot,
} = require("./support/comment-gate.cjs");

test("a known base confirms the latest edit after an older unversioned save", async () => {
  const gate = createGate();
  let finishUnversioned;
  const first = gate.local(
    () =>
      new Promise((resolve) => {
        finishUnversioned = resolve;
      }),
    snapshot("first edit"),
  );
  await gate.read(() =>
    Promise.resolve(
      Response.json({ version: 1, threads: JSON.parse(original).threads }),
    ),
  );
  const edit = { ...JSON.parse(snapshot("latest edit")), baseVersion: 1 };
  const merged = JSON.parse(JSON.stringify(edit));
  merged.threads[0].messages.push({ id: "external", body: "external reply" });
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(merged), true, 2)),
    JSON.stringify(edit),
  );
  finishUnversioned(new Response(null, { status: 502 }));
  await first;
  assert.strictEqual(gate.canReload(), true);
});

test("a known-base snapshot confirms reversal of an earlier unversioned reply", async () => {
  const gate = createGate();
  const optimistic = JSON.parse(original);
  optimistic.threads[0].messages.push({
    id: "reply",
    body: "optimistic reply",
  });
  let finishUnversioned;
  const first = gate.local(
    () =>
      new Promise((resolve) => {
        finishUnversioned = resolve;
      }),
    JSON.stringify(optimistic),
  );
  const base = { ...JSON.parse(original), baseVersion: 1 };
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 1, threads: base.threads })),
  );
  optimistic.threads[0].messages.push({
    id: "external",
    body: "external reply",
  });
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(optimistic), true, 3)),
    JSON.stringify(base),
  );
  finishUnversioned(acceptSnapshot(JSON.stringify(optimistic), false, 2));
  await first;
  assert.strictEqual(gate.canReload(), false);

  const repaired = optimistic.threads[0].messages.filter(
    ({ id }) => id !== "reply",
  );
  optimistic.threads[0].messages = repaired;
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 4, threads: optimistic.threads })),
  );
  assert.strictEqual(gate.canReload(), true);
});

test("a late versionless replacement cannot drop a reply retained by the latest save", async () => {
  const gate = createGate();
  let finishReplacement;
  const replacement = gate.local(
    () =>
      new Promise((resolve) => {
        finishReplacement = resolve;
      }),
    snapshot("local edit"),
  );
  const base = { ...JSON.parse(original), baseVersion: 1 };
  base.threads[0].messages.push({ id: "existing", body: "keep this reply" });
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 1, threads: base.threads })),
  );
  base.threads[0].messages[0].body = "local edit";
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(base), false, 2)),
    JSON.stringify(base),
  );
  finishReplacement(acceptSnapshot(snapshot("local edit"), false, 3));
  await replacement;
  assert.strictEqual(gate.canReload(), false);

  base.threads[0].messages.push({ id: "external", body: "another reply" });
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 4, threads: base.threads })),
  );
  assert.strictEqual(gate.canReload(), true);
});

for (const earlierBody of [null, "old body"]) {
  test(`two known-base saves retain replacement evidence for ${earlierBody ? "edited" : "new"} replies`, async () => {
    const gate = createGate();
    const replacementBody = JSON.parse(snapshot("latest edit"));
    if (earlierBody)
      replacementBody.threads[0].messages.push({
        id: "reply",
        body: earlierBody,
      });
    let finishReplacement;
    const replacement = gate.local(
      () =>
        new Promise((resolve) => {
          finishReplacement = resolve;
        }),
      JSON.stringify(replacementBody),
    );
    const firstBase = { ...JSON.parse(original), baseVersion: 1 };
    if (earlierBody)
      firstBase.threads[0].messages.push({ id: "reply", body: earlierBody });
    await gate.read(() =>
      Promise.resolve(
        Response.json({ version: 1, threads: firstBase.threads }),
      ),
    );
    const firstEdit = {
      ...JSON.parse(JSON.stringify(firstBase)),
      baseVersion: 1,
    };
    firstEdit.threads[0].messages[0].body = "first edit";
    await gate.local(
      () =>
        Promise.resolve(acceptSnapshot(JSON.stringify(firstEdit), false, 2)),
      JSON.stringify(firstEdit),
    );
    const secondBase = JSON.parse(snapshot("first edit"));
    secondBase.threads[0].messages.push({
      id: "reply",
      body: "latest reply body",
    });
    await gate.read(() =>
      Promise.resolve(
        Response.json({ version: 3, threads: secondBase.threads }),
      ),
    );
    const latest = { ...secondBase, baseVersion: 3 };
    latest.threads[0].messages[0].body = "latest edit";
    await gate.local(
      () => Promise.resolve(acceptSnapshot(JSON.stringify(latest), false, 4)),
      JSON.stringify(latest),
    );
    finishReplacement(
      acceptSnapshot(JSON.stringify(replacementBody), false, 5),
    );
    await replacement;
    assert.strictEqual(gate.canReload(), false);

    await gate.read(() =>
      Promise.resolve(Response.json({ version: 6, threads: latest.threads })),
    );
    assert.strictEqual(gate.canReload(), true);
  });
}

test("a settled replacement cannot make later external reply edits part of local intent", async () => {
  const gate = createGate();
  let finishReplacement;
  const replacement = gate.local(
    () =>
      new Promise((resolve) => {
        finishReplacement = resolve;
      }),
    original,
  );
  await gate.read(() =>
    Promise.resolve(
      Response.json({ version: 1, threads: JSON.parse(original).threads }),
    ),
  );
  const firstEdit = { ...JSON.parse(snapshot("first edit")), baseVersion: 1 };
  let finishFirstEdit;
  const savingFirstEdit = gate.local(
    () =>
      new Promise((resolve) => {
        finishFirstEdit = resolve;
      }),
    JSON.stringify(firstEdit),
  );
  finishReplacement(acceptSnapshot(original, false, 2));
  await replacement;

  const newerBase = JSON.parse(original);
  newerBase.threads[0].messages.push({ id: "external", body: "another reply" });
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 3, threads: newerBase.threads })),
  );
  const latest = { ...newerBase, baseVersion: 3 };
  latest.threads[0].messages[0].body = "latest edit";
  const merged = JSON.parse(JSON.stringify(latest));
  merged.threads[0].messages[1].body = "another tab edited this reply";
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(merged), true, 4)),
    JSON.stringify(latest),
  );
  finishFirstEdit(new Response(null, { status: 502 }));
  await savingFirstEdit;
  assert.strictEqual(gate.canReload(), true);
});

test("a delayed acknowledgment can prove a replacement predates the latest known base", async () => {
  const gate = createGate();
  let finishReplacement;
  const replacement = gate.local(
    () =>
      new Promise((resolve) => {
        finishReplacement = resolve;
      }),
    original,
  );
  const base = { ...JSON.parse(original), baseVersion: 2 };
  base.threads[0].messages.push({
    id: "external",
    body: "first external body",
  });
  await gate.read(() =>
    Promise.resolve(Response.json({ version: 2, threads: base.threads })),
  );
  const edit = JSON.parse(JSON.stringify(base));
  edit.threads[0].messages[0].body = "local edit";
  const merged = JSON.parse(JSON.stringify(edit));
  merged.threads[0].messages[1].body = "latest external body";
  await gate.local(
    () => Promise.resolve(acceptSnapshot(JSON.stringify(merged), true, 4)),
    JSON.stringify(edit),
  );
  finishReplacement(acceptSnapshot(original, false, 1));
  await replacement;
  assert.strictEqual(gate.canReload(), true);
});
