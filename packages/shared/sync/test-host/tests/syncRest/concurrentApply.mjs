import assert from "node:assert/strict";
import postgres from "postgres";
import { applyDirectly, storedBy } from "./applyFixture.mjs";
import { asCaller, settings } from "./fixture.mjs";

async function _waitForBlockedApply(observer, writer) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const [state] = await observer`select exists(
      select 1 from pg_stat_activity where datname=current_database()
        and wait_event_type='Lock' and ${writer} = any(pg_blocking_pids(pid))
    ) as blocked`;
    if (state.blocked) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("apply never reached the concurrent write");
}

/**
 * Hold an ordinary write open until PostgreSQL confirms that the apply waits
 * for it, then commit the write. By default the apply makes one attempt on its
 * own connection, so the first answer is visible before any transport repeats
 * the transaction. Pass `send` to deliver the operation another way, and
 * `meanwhile` to let something else finish while the apply waits.
 */
async function applyDuringWrite({
  writeAs,
  write,
  applyAs,
  operation,
  send = (connection) => applyDirectly(applyAs, operation, { connection }),
  meanwhile = () => {},
}) {
  const observer = postgres(settings.DB_URL, { max: 1 });
  const caller = postgres(settings.DB_URL, { max: 1 });
  let pending;
  try {
    await asCaller(writeAs, async (sql) => {
      const rows = await write(sql);
      assert.equal(rows.length, 1, "ordinary write reaches the target");
      pending = send(caller);
      await _waitForBlockedApply(observer, rows[0].writer);
      await meanwhile();
    });
    return await pending;
  } finally {
    await Promise.allSettled([pending]);
    await caller.end();
    await observer.end();
  }
}

/** The first attempt stores nothing and says nothing about the records. */
async function assertStoredNothing({ reply, error }, operation, contents) {
  assert.equal(
    reply,
    undefined,
    "the attempt that met another save has no answer",
  );
  assert.equal(error.code, "40001");
  assert.equal(error.detail ?? null, null);
  assert.equal(error.hint ?? null, null);
  contents.forEach((content) =>
    assert.ok(!error.message.includes(content), "no record values"),
  );
  assert.deepEqual(await storedBy(operation), {
    receipts: 0,
    writers: 0,
    replacements: 0,
  });
}

export { applyDuringWrite, assertStoredNothing };
