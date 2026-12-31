import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import {
  RestClient,
  asCaller,
  db,
  digestEntries,
  envelope,
  ids,
  keyGroup,
  roles,
  serverId,
  userId,
  workspaceId,
} from "./fixture.mjs";

async function _ordinarySnapshot(role) {
  const rows = await asCaller(
    role,
    (sql) => sql`
    select id::text as key, xmin::text as version, jsonb_build_object('id',id,'name',name) as row
    from public.individuals where workspace_id = ${workspaceId}`,
  );
  return new Map(rows.map((entry) => [entry.key, entry]));
}

function _comparison(staged, more, allKeys) {
  const digests = {};
  const keys = {};
  const buckets = Map.groupBy(staged.values(), ({ key }) => keyGroup(key));
  for (const [group, entries] of buckets) {
    if (allKeys || more.includes(group)) {
      entries.forEach(({ key, version }) => {
        keys[key] = version;
      });
    } else {
      digests[group] = digestEntries(entries);
    }
  }
  return envelope("individuals", keys, {
    groups: {
      individuals: {
        columns: ["id", "name"],
        scope: { column: "workspace_id" },
        digests,
      },
    },
  });
}

/**
 * Whether the size limits ended a reply early. It then names a group that the
 * request listed or left empty, because only a digest can fail to match.
 */
function _isCutShort(payload, reply) {
  const { digests } = payload.groups.individuals;
  return reply.more.individuals.some((group) => !(group in digests));
}

async function _reconcile(reader) {
  const staged = new Map(reader.rows);
  let more = [];
  let finished = 0;
  for (let round = 1; round <= 10; round++) {
    const isBusy = finished >= 3;
    reader.busyComparisons += isBusy ? 1 : 0;
    const payload = _comparison(staged, more, isBusy);
    const reply = await RestClient.pull(reader.role, payload, reader);
    assert.equal(reply.serverId, serverId);
    assert.ok(reply.changes.individuals.length <= 1000, "page change count");
    assert.ok(reader.peakBytes <= 4194304, "fixture replies stay under 4 MiB");
    reply.gone.individuals.forEach((key) => staged.delete(key));
    reply.changes.individuals.forEach((entry) => staged.set(entry.key, entry));
    if (reply.complete) {
      assert.deepEqual(reply.more, {});
      reader.rows = staged;
      reader.maxRequests = Math.max(round, reader.maxRequests);
      return;
    }
    more = reply.more.individuals;
    assert.ok(
      more.length > 0,
      "an incomplete reply specifies unfinished groups",
    );
    finished += _isCutShort(payload, reply) ? 0 : 1;
  }
  assert.fail("one comparison took more than ten requests");
}

async function _seedLiveTable() {
  const concept = randomUUID();
  const status = randomUUID();
  await db.begin(async (sql) => {
    await sql`insert into public.concepts
      (id,owner_id,workspace_id,name,allow_manual_creation,default_status_id)
      values (${concept},${ids.get(userId(roles.owner))},${workspaceId},'Live',true,${status})`;
    await sql`insert into public.concept_statuses (id,workspace_id,concept_id,name,color,position)
      values (${status},${workspaceId},${concept},'Open','#40c057',0)`;
    await sql`insert into public.individuals (workspace_id,concept_id,name,external_id,status_id)
      select ${workspaceId},${concept},'0',n::text,${status} from generate_series(1,1203) n`;
  });
  return concept;
}

test("three REST readers converge within ten requests during 729 separate commits", async (t) => {
  const concept = await _seedLiveTable();
  const readers = ["viewer", "editor", "admin"].map((role) => ({
    role,
    rows: new Map(),
    snapshots: [],
    maxRequests: 0,
    busyComparisons: 0,
    peakBytes: 0,
  }));
  const initial = await _ordinarySnapshot("owner");
  assert.equal(initial.size, 1203);
  for (const reader of readers) {
    await _reconcile(reader);
    assert.equal(reader.maxRequests, 2, "the cold pull requires continuation");
    assert.ok(
      isDeepStrictEqual(reader.rows, initial),
      "cold rows match the original snapshot",
    );
  }

  // Each write touches the next distinct row. The largest observed number
  // identifies the exact committed prefix that could be seen in one snapshot.
  const writes = [];
  let writing = true;
  const writer = async () => {
    try {
      for (let n = 1; n <= 729; n++) {
        const [entry] = await asCaller(
          "owner",
          (sql) => sql`
          update public.individuals set name = ${String(n)}
          where concept_id = ${concept} and external_id = ${String(n)}
          returning id::text as key, xmin::text as version,
            jsonb_build_object('id',id,'name',name) as row`,
        );
        assert.ok(entry, "each transaction updates one record");
        writes.push(entry);
      }
    } finally {
      writing = false;
    }
  };
  const readWhileBusy = async (reader) => {
    while (writing) {
      await _reconcile(reader);
      reader.snapshots.push(reader.rows);
    }
  };
  // Settle pending work even on an assertion failure before tearing down.
  const runs = await Promise.allSettled([
    writer(),
    ...readers.map(readWhileBusy),
  ]);
  for (const run of runs) {
    if (run.status === "rejected") {
      throw run.reason;
    }
  }
  assert.equal(
    new Set(writes.map(({ version }) => version)).size,
    729,
    "distinct commits",
  );
  for (const reader of readers) {
    let intermediate = 0;
    for (const snapshot of reader.snapshots) {
      const end = Math.max(
        ...Array.from(snapshot.values(), (entry) => Number(entry.row.name)),
      );
      if (end > 0 && end < writes.length) {
        intermediate++;
      }
      const expected = new Map(initial);
      writes.slice(0, end).forEach((entry) => expected.set(entry.key, entry));
      assert.ok(
        isDeepStrictEqual(snapshot, expected),
        "every completion equals one committed snapshot",
      );
    }
    assert.ok(intermediate > 0, "reader completed while commits were arriving");
    assert.ok(
      reader.busyComparisons > 0,
      "a busy comparison reached the all-keys request",
    );
    await _reconcile(reader);
    const quiet = await _ordinarySnapshot(reader.role);
    assert.ok(
      isDeepStrictEqual(reader.rows, quiet),
      "quiet reconciliation matches one ordinary SELECT",
    );
    t.diagnostic(
      `${reader.role} completed ${intermediate} live comparisons, max ${reader.maxRequests} requests, peak ${reader.peakBytes} reply bytes`,
    );
  }
});
