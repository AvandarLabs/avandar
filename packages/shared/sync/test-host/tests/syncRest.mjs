/** Signed-in pull, apply and ordinary caller comparisons on local Supabase. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import postgres from "postgres";
import { assembleKit } from "../../sql/assemble.mjs";

const settings = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], {
    stdio: ["ignore", "pipe", "ignore"],
  }),
);
for (const [raw, protocols] of [
  [settings.DB_URL, ["postgres:", "postgresql:"]],
  [settings.API_URL, ["http:", "https:"]],
]) {
  const url = new URL(raw);
  assert.ok(
    protocols.includes(url.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
      !url.search,
    "local loopback service without endpoint overrides required",
  );
}
const db = postgres(settings.DB_URL, { max: 1 });
const roles = {
  owner: 1,
  viewer: 2,
  editor: 3,
  stranger: 4,
  admin: 6,
  singleShare: 7,
  noWorkspace: 8,
};
const tokens = {};
const ids = new Map();
const scopes = new Map();
const decimalFields = new Map();
const fixture = readFileSync(
  "supabase/tests/database/sync/pull.test.sql",
  "utf8",
);
const { examples } = JSON.parse(
  readFileSync(new URL("../../fixtures/wire.json", import.meta.url), "utf8"),
);
const workspaceId = _fixtureId("c2100001-0000-4000-8000-000000000001");
const secondWorkspace = _fixtureId("c2100002-0000-4000-8000-000000000002");
const crosswalkId = _fixtureId("c2700001-0000-4000-8000-000000000001");
const identities = [];
let serverId;

function _fixtureId(original) {
  if (!ids.has(original)) {
    ids.set(original, randomUUID());
  }
  return ids.get(original);
}

function _userId(number) {
  return `c200000${number}-0000-4000-8000-00000000000${number}`;
}

function _fixtureBlock(name) {
  const [, section] = fixture.split(`-- Begin shared REST ${name}.`);
  const [sql, tail] = section.split(`-- End shared REST ${name}.`);
  assert.ok(tail, "shared SQL fixture must be delimited");
  return sql;
}

async function _request(path, body, token) {
  const result = await fetch(`${settings.API_URL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      apikey: settings.ANON_KEY,
      Authorization: `Bearer ${token ?? settings.ANON_KEY}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
  });
  const raw = await result.text();
  return {
    status: result.status,
    body: JSON.parse(raw),
    bytes: Buffer.byteLength(raw),
  };
}

function _envelope(table, keys = {}, extra = {}) {
  const spec = scopes.get(table);
  return {
    contract: 1,
    serverId,
    workspaceId: spec.scope === "account" ? null : workspaceId,
    groups: { [table]: spec },
    keys: { [table]: keys },
    ...extra,
  };
}

async function _pull(role, request, metrics) {
  const reply = await _request(
    "/rest/v1/rpc/sync_pull",
    { p_request: request },
    tokens[role],
  );
  assert.equal(reply.status, 200, "signed-in pull succeeds");
  if (metrics) {
    metrics.peakBytes = Math.max(metrics.peakBytes, reply.bytes);
  }
  return reply.body;
}

function _group(key) {
  return createHash("sha256").update(key, "utf8").digest()[0];
}

function _digest(entries) {
  const hash = createHash("sha256");
  entries
    .toSorted((a, b) => Buffer.compare(Buffer.from(a.key), Buffer.from(b.key)))
    .forEach(({ key, version }) => hash.update(`${key} ${version}\n`, "utf8"));
  return hash.digest("hex");
}

before(async () => {
  const passwords = {};
  for (const [role, number] of Object.entries(roles)) {
    const password = `Local-test-${randomUUID()}`;
    const email = `sync-rest-${randomUUID()}@test.dev`;
    const created = await _request(
      "/auth/v1/admin/users",
      { email, password, email_confirm: true },
      settings.SERVICE_ROLE_KEY,
    );
    assert.ok([200, 201].includes(created.status), "local identity setup");
    identities.push(created.body.id);
    ids.set(_userId(number), created.body.id);
    passwords[role] = { email, password };
  }
  identities.push(_fixtureId(_userId(5)));
  // The pgTAP scenario is rolled back. Give this committed copy unique IDs,
  // slugs and emails, and delete only the identities this run allocated.
  const suffix = randomUUID().slice(0, 8);
  const setup = _fixtureBlock("fixtures")
    .replaceAll(/c2[0-9]{6}-0000-4000-8000-[0-9]{12}/g, _fixtureId)
    .replaceAll("@test.dev", `-${suffix}@test.dev`)
    .replaceAll("crosswalk-children-", `cw-${suffix}-`);
  await db.begin(async (sql) => {
    await sql.unsafe(setup);
    await sql.unsafe(_fixtureBlock("scopes"));
    const inventory = await sql`
      select i.relation, i.projection,
        array_agg(a.attname order by a.attnum) as columns,
        array_agg(a.attname) filter (where a.atttypid in ('int8'::regtype,'numeric'::regtype)) as decimals
      from pull_inventory i
      join pg_attribute a on a.attrelid = ('public.' || i.relation)::regclass
      where a.attnum > 0 and not a.attisdropped
        and has_column_privilege('authenticated', a.attrelid, a.attnum, 'SELECT')
      group by i.relation, i.projection`;
    for (const { relation, columns, projection, decimals } of inventory) {
      scopes.set(relation, { columns, digests: {}, ...projection });
      decimalFields.set(relation, decimals ?? []);
    }
    await sql`drop table pull_inventory`;
  });
  for (const role of Object.keys(roles)) {
    const session = await _request(
      "/auth/v1/token?grant_type=password",
      passwords[role],
    );
    assert.equal(session.status, 200, "local password sign-in");
    tokens[role] = session.body.access_token;
  }
  const hello = await _pull(
    "owner",
    _envelope("comments", {}, { serverId: null }),
  );
  serverId = hello.serverId;
  assert.match(serverId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(hello, { ...examples.pullIdentityResponse, serverId });
});

after(async () => {
  try {
    await db`delete from public.workspaces where id in (${workspaceId}, ${secondWorkspace})`;
    if (identities.length > 0) {
      await db`delete from auth.users where id in ${db(identities)}`;
    }
  } finally {
    await db.end();
  }
});

function _wireRows(table, rows) {
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([name, value]) => [
        name,
        value !== null && decimalFields.get(table).includes(name)
          ? String(value)
          : value,
      ]),
    ),
  );
}

function _sorted(rows) {
  return rows.toSorted((a, b) =>
    JSON.stringify(a, Object.keys(a).sort()).localeCompare(
      JSON.stringify(b, Object.keys(b).sort()),
    ),
  );
}

for (const role of Object.keys(roles)) {
  test(`${role}: public pull matches ordinary reads of all 62 tables`, async () => {
    assert.equal(scopes.size, 62);
    for (const [table, { columns, scope }] of scopes) {
      const query = new URLSearchParams({ select: columns.join(",") });
      if (scope.through) {
        const parent = {
          role_group_id: "role_groups",
          user_group_id: "user_groups",
          map_id: "maps",
          data_page_id: "dashboards",
        }[scope.through[0]];
        const parents = await _request(
          `/rest/v1/${parent}?select=id&workspace_id=eq.${workspaceId}`,
          undefined,
          tokens[role],
        );
        assert.equal(parents.status, 200);
        const keys = parents.body.map(({ id }) => id);
        query.set(
          scope.through[0],
          keys.length ? `in.(${keys.join(",")})` : "is.null",
        );
      } else if (scope.column) {
        query.set(scope.column, `eq.${workspaceId}`);
      }
      const normal = await _request(
        `/rest/v1/${table}?${query}`,
        undefined,
        tokens[role],
      );
      assert.equal(normal.status, 200, `ordinary ${table} read`);
      const reply = await _pull(role, _envelope(table));
      assert.equal(reply.complete, true, `complete ${table} comparison`);
      const rows = reply.changes[table].map((entry) => entry.row);
      assert.ok(
        isDeepStrictEqual(
          _sorted(rows),
          _sorted(_wireRows(table, normal.body)),
        ),
        `${table} matches ordinary SELECT`,
      );
      if (table === "crosswalks__mappings") {
        const rpc = await _request(
          "/rest/v1/rpc/rpc_crosswalks__list_mappings",
          { p_crosswalk_id: crosswalkId },
          tokens[role],
        );
        assert.equal(rpc.status, 200);
        const mappings = rows.filter((row) => row.crosswalk_id === crosswalkId);
        assert.ok(
          isDeepStrictEqual(
            _sorted(mappings),
            _sorted(_wireRows(table, rpc.body)),
          ),
          "complete mappings RPC matches pull for empty, mixed and hidden layouts",
        );
        if (role === "viewer") {
          const layoutIds = new Set(mappings.map((row) => row.layout_id));
          assert.ok(
            layoutIds.has(_fixtureId("c2710004-0000-4000-8000-000000000004")),
            "empty",
          );
          assert.ok(
            layoutIds.has(_fixtureId("c2710002-0000-4000-8000-000000000002")),
            "mixed",
          );
          assert.ok(
            !layoutIds.has(_fixtureId("c2710003-0000-4000-8000-000000000003")),
            "hidden",
          );
        }
      }
    }
  });
}

test("unsigned REST pull is rejected", async () => {
  const result = await _request("/rest/v1/rpc/sync_pull", {
    p_request: _envelope("crosswalks"),
  });
  assert.ok([401, 403].includes(result.status));
});

test("shared pull examples match both signed-in replies for a stale comment", async () => {
  const { pullRequest, pullContinuationRequest } = examples;
  // The reader holds a comment from a workspace they can no longer see.
  for (const [request, expected] of [
    [pullRequest, examples.pullResponse],
    [pullContinuationRequest, examples.pullCompleteResponse],
  ]) {
    const reply = await _pull("stranger", {
      ...request,
      workspaceId,
      serverId,
    });
    assert.deepEqual(reply, { ...expected, serverId });
    assert.equal(request.serverId, examples.pullIdentityResponse.serverId);
    assert.equal(expected.serverId, request.serverId);
  }

  const [held] = examples.pullDigestVector.entries;
  assert.deepEqual(pullRequest.groups.comments.digests, {
    [_group(held.key)]: _digest([held]),
  });
  assert.deepEqual(pullContinuationRequest, {
    ...pullRequest,
    groups: {
      ...pullRequest.groups,
      comments: { ...pullRequest.groups.comments, digests: {} },
    },
    keys: { comments: { [held.key]: held.version } },
  });
});

test("listed keys override digests in the groups of the shared UTF-8 vector", async () => {
  const { entries, digest } = examples.pullDigestVector;
  assert.deepEqual(
    entries.map(({ key }) => _group(key)),
    entries.map(({ group }) => group),
  );
  assert.equal(_digest(entries.toReversed()), digest);
  const digests = Object.fromEntries(
    entries.map(({ group }) => [group, "0".repeat(64)]),
  );
  const keys = Object.fromEntries(
    entries.map(({ key, version }) => [key, version]),
  );
  const request = _envelope("comments", keys);
  request.groups.comments = { ...request.groups.comments, digests };
  const reply = await _pull("viewer", request);
  assert.equal(reply.complete, true);
  assert.deepEqual(reply.more, {});
  assert.deepEqual(
    reply.gone.comments,
    entries.toSorted((a, b) => a.group - b.group).map((e) => e.key),
  );
});

test("REST continuation returns missing rows and resets after server replacement", async () => {
  const request = _envelope("crosswalks__layouts");
  const spec = request.groups.crosswalks__layouts;
  request.groups.crosswalks__layouts = {
    ...spec,
    digests: { 0: "0".repeat(64) },
  };
  const first = await _pull("viewer", request);
  assert.equal(first.complete, false);
  assert.deepEqual(first.more.crosswalks__layouts, [0]);
  const next = await _pull(
    "viewer",
    _envelope("crosswalks__layouts", { missing: "1" }),
  );
  assert.deepEqual(next.gone.crosswalks__layouts, ["missing"]);
  assert.equal(next.complete, true);
  const keys = Object.fromEntries(
    next.changes.crosswalks__layouts.map((e) => [e.key, e.version]),
  );
  const unchanged = await _pull(
    "viewer",
    _envelope("crosswalks__layouts", keys),
  );
  assert.deepEqual(unchanged.changes.crosswalks__layouts, []);
  const restored = await _pull(
    "viewer",
    _envelope("crosswalks__layouts", keys, { serverId: randomUUID() }),
  );
  assert.deepEqual(restored, { ...examples.pullIdentityResponse, serverId });
});

test("REST pull answers 100,000 listed keys and refuses more than 16 MiB", async (t) => {
  const listed = (count, version) =>
    _envelope(
      "individuals",
      Object.fromEntries(
        Array.from({ length: count }, (_, index) => [
          `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
          version,
        ]),
      ),
    );
  const started = performance.now();
  const reply = await _pull("owner", listed(100_000, "4294967295"));
  t.diagnostic(`100,000 keys in ${Math.round(performance.now() - started)} ms`);
  assert.equal(reply.complete, true);
  assert.equal(reply.gone.individuals.length, 100_000);
  assert.deepEqual(await _pull("owner", listed(1, "x".repeat(16_777_216))), {
    status: "error",
    reason: "request_too_large",
  });
});

const REPEATABLE_READ = "isolation level repeatable read";

async function _asCaller(role, run, { connection = db, isolation = "" } = {}) {
  return connection.begin(isolation, async (sql) => {
    await sql`set local role authenticated`;
    await sql`select set_config('request.jwt.claims',
      ${JSON.stringify({ sub: ids.get(_userId(roles[role])), role: "authenticated" })}, true)`;
    return run(sql);
  });
}

async function _ordinarySnapshot(role) {
  const rows = await _asCaller(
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
  const buckets = Map.groupBy(staged.values(), ({ key }) => _group(key));
  for (const [group, entries] of buckets) {
    if (allKeys || more.includes(group)) {
      entries.forEach(({ key, version }) => {
        keys[key] = version;
      });
    } else {
      digests[group] = _digest(entries);
    }
  }
  return _envelope("individuals", keys, {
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
    const reply = await _pull(reader.role, payload, reader);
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
      values (${concept},${ids.get(_userId(roles.owner))},${workspaceId},'Live',true,${status})`;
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
        const [entry] = await _asCaller(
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

async function _apply(role, operation) {
  return _request(
    "/rest/v1/rpc/sync_apply",
    { p_request: operation },
    tokens[role],
  );
}

/** Send the same bytes again only after 40001, five attempts at most. */
async function _applyUntilSettled(role, operation) {
  for (let attempts = 1; attempts <= 5; attempts++) {
    const reply = await _apply(role, operation);
    if (reply.body.code !== "40001") {
      assert.equal(reply.status, 200, `settled apply, got ${reply.body.code}`);
      return { attempts, body: reply.body };
    }
  }
  assert.fail("the operation met another save in all five attempts");
}

/** One attempt in the caller's own transaction, without a transport retry. */
async function _applyDirectly(role, operation, options) {
  try {
    const [{ reply }] = await _asCaller(
      role,
      async (sql) => {
        // Fail instead of waiting forever for a lock this test holds itself.
        await sql`set local lock_timeout='5s'`;
        return sql`select public.sync_apply(${sql.json(operation)}) as reply`;
      },
      { isolation: REPEATABLE_READ, ...options },
    );
    return { reply };
  } catch (error) {
    return { error };
  }
}

/** Everything one operation may store, apart from the records themselves. */
async function _storedBy({ operationId }) {
  const [stored] = await db`select
    (select count(*)::int from private.sync_receipts where operation_id=${operationId}) as receipts,
    (select count(*)::int from private.sync_last_writers where operation_id=${operationId}) as writers,
    (select count(*)::int from public.sync_replaced_versions where operation_id=${operationId}) as replacements`;
  return stored;
}

async function _seedApplyCase(id = randomUUID()) {
  const concept = randomUUID();
  const status = randomUUID();
  await db.begin(async (sql) => {
    await sql`insert into public.concepts (id,owner_id,workspace_id,name,allow_manual_creation,default_status_id)
      values (${concept},${ids.get(_userId(roles.owner))},${workspaceId},'Apply case',true,${status})`;
    await sql`insert into public.concept_statuses (id,workspace_id,concept_id,name,color,position)
      values (${status},${workspaceId},${concept},'Open','#40c057',0)`;
    await sql`insert into public.individuals (id,workspace_id,concept_id,name,external_id,status_id)
      values (${id},${workspaceId},${concept},'Apply record',${id},${status})`;
  });
  return { id, concept, status };
}

test("apply: a repeated save checks the proof of deletion again", async () => {
  const removed = await _seedApplyCase();
  const { id: kept } = await _seedApplyCase();
  const edits = [kept, removed.id].map((key) => ({
    table: "individuals",
    key,
    kind: "update",
    data: { name: "Offline rename" },
  }));
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: edits,
  };
  const refused = {
    ...examples.applyRefusedResponse,
    operationId: operation.operationId,
    change: 1,
  };
  const deletion = await _apply("owner", {
    ...operation,
    operationId: randomUUID(),
    changes: [{ table: "individuals", key: removed.id, kind: "delete" }],
  });
  assert.equal(deletion.body.status, "accepted");
  for (const attempt of ["first answer", "repeat"]) {
    const reply = await _apply("owner", operation);
    assert.equal(reply.status, 200);
    assert.deepEqual(reply.body, { ...refused, reason: "deleted" }, attempt);
  }
  await db`delete from private.sync_deletion_evidence where row_id=${removed.id}`;
  const reply = await _apply("owner", operation);
  assert.deepEqual(reply.body, refused, "a repeat without the proof");
  const [row] = await db`select name from public.individuals where id=${kept}`;
  assert.equal(row.name, "Apply record", "no part of the save was written");
  assert.deepEqual(await _storedBy(operation), {
    receipts: 1,
    writers: 0,
    replacements: 0,
  });
});

test("apply: five concurrent REST copies commit one comment and one receipt", async (t) => {
  const record = await _seedApplyCase();
  const key = randomUUID();
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "comments",
        key,
        kind: "insert",
        data: {
          individual_id: record.id,
          body: { type: "doc", content: [{ type: "paragraph" }] },
          body_text: "once",
        },
      },
    ],
  };
  const copies = await Promise.all(
    Array.from({ length: 5 }, () => _applyUntilSettled("owner", operation)),
  );
  assert.equal(copies[0].body.status, "accepted");
  assert.equal(copies[0].body.rows.comments.length, 1);
  copies.forEach(({ body }) =>
    assert.deepEqual(body, copies[0].body, "every copy gets the same answer"),
  );
  t.diagnostic(`attempts per copy: ${copies.map(({ attempts }) => attempts)}`);
  const [counts] = await db`select
    (select count(*)::int from public.comments where id=${key}) as comments,
    (select count(*)::int from public.activity_events where comment_id=${key} and kind='comment_created') as events,
    (select count(*)::int from private.sync_receipts where operation_id=${operation.operationId}) as receipts`;
  assert.deepEqual(counts, { comments: 1, events: 1, receipts: 1 });
  const reused = await _apply("owner", {
    ...operation,
    changes: [
      {
        ...operation.changes[0],
        data: { ...operation.changes[0].data, body_text: "different" },
      },
    ],
  });
  assert.equal(reused.body.reason, "id_reused");
  const observedEdit = {
    ...examples.publicApplyUpdateRequest,
    workspaceId,
    operationId: randomUUID(),
    changes: examples.publicApplyUpdateRequest.changes.map((change) => ({
      ...change,
      key,
    })),
  };
  assert.equal(
    (await _apply("owner", observedEdit)).body.status,
    "accepted",
    "shared from fixture applies through public REST",
  );
  await _asCaller(
    "owner",
    (sql) =>
      sql`update public.comments set body_text='current' where id=${key}`,
  );
  const replay = await _apply("owner", operation);
  assert.equal(
    replay.body.rows.comments[0].body_text,
    "current",
    "lost reply replays current permitted rows",
  );
  assert.equal(
    (await _request("/rest/v1/rpc/sync_apply", { p_request: operation }))
      .status,
    401,
  );
});

test("apply: writes match ordinary caller outcomes for every role", async () => {
  for (const role of Object.keys(roles)) {
    const record = await _seedApplyCase();
    let direct;
    try {
      direct = await _asCaller(
        role,
        (sql) =>
          sql`update public.individuals set name='role edit' where id=${record.id} returning id`,
      );
    } catch (error) {
      assert.equal(error.code, "42501");
      direct = [];
    }
    const response = await _apply(role, {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "individuals",
          key: record.id,
          kind: "update",
          from: { name: "Apply record" },
          data: { name: "role edit" },
        },
      ],
    });
    assert.equal(response.status, 200);
    assert.equal(
      response.body.status,
      direct.length ? "accepted" : "refused",
      `${role} update parity`,
    );
    const key = randomUUID();
    const data = {
      id: key,
      workspace_id: workspaceId,
      individual_id: record.id,
      body: { type: "doc" },
      body_text: "role insert",
    };
    let inserted = false;
    try {
      await _asCaller(
        role,
        (sql) => sql`insert into public.comments ${sql(data)}`,
      );
      inserted = true;
    } catch (error) {
      assert.ok(["42501", "23514"].includes(error.code));
    }
    const insert = await _apply(role, {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "comments",
          key: randomUUID(),
          kind: "insert",
          data: { ...data, id: undefined },
        },
      ],
    });
    assert.equal(
      insert.body.status,
      inserted ? "accepted" : "refused",
      `${role} insert parity`,
    );
    const upsertData = {
      id: record.id,
      workspace_id: workspaceId,
      concept_id: record.concept,
      status_id: record.status,
      name: "role upsert",
      external_id: record.id,
    };
    let upserted = false;
    try {
      await _asCaller(
        role,
        (sql) =>
          sql`insert into public.individuals ${sql(upsertData)} on conflict(id) do update set name=excluded.name`,
      );
      upserted = true;
    } catch (error) {
      assert.equal(error.code, "42501");
    }
    const upsert = await _apply(role, {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "individuals",
          key: record.id,
          kind: "upsert",
          data: upsertData,
        },
      ],
    });
    assert.equal(
      upsert.body.status,
      upserted ? "accepted" : "refused",
      `${role} upsert parity`,
    );
    const deletion = await _seedApplyCase();
    const removed = await _asCaller(
      role,
      (sql) =>
        sql`delete from public.individuals where id=${record.id} returning id`,
    );
    const remove = await _apply(role, {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "individuals",
          key: deletion.id,
          kind: "delete",
          from: { name: "Apply record" },
        },
      ],
    });
    assert.equal(
      remove.body.status,
      removed.length ? "accepted" : "refused",
      `${role} delete parity`,
    );
  }
});

test("apply: a real row lock timeout leaves no receipt or partial update", async () => {
  const record = await _seedApplyCase();
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: record.id,
        kind: "update",
        from: { name: "Apply record" },
        data: { name: "locked" },
      },
    ],
  };
  const blocker = postgres(settings.DB_URL, { max: 1 });
  try {
    await blocker.begin(async (locked) => {
      await locked`select id from public.individuals where id=${record.id} for update`;
      await assert.rejects(
        _asCaller(
          "owner",
          async (sql) => {
            await sql`set local lock_timeout='50ms'`;
            await sql`select public.sync_apply(${sql.json(operation)})`;
          },
          { isolation: REPEATABLE_READ },
        ),
        (error) => error.code === "55P03",
      );
    });
    const [count] =
      await db`select count(*)::int as receipts from private.sync_receipts where operation_id=${operation.operationId}`;
    assert.equal(count.receipts, 0);
    const reply = await _apply("owner", operation);
    assert.equal(
      reply.body.status,
      "accepted",
      "unchanged retry succeeds after the lock releases",
    );
  } finally {
    await blocker.end();
  }
});

test("apply: a real deadlock rolls back the victim receipt and every write", async () => {
  const first = await _seedApplyCase();
  const second = await _seedApplyCase();
  const [a, b] = [first.id, second.id].sort();
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [a, b].map((key) => ({
      table: "individuals",
      key,
      kind: "update",
      from: { name: "Apply record" },
      data: { name: "deadlock edit" },
    })),
  };
  const name = `sync-apply-deadlock-${randomUUID()}`;
  const victim = postgres(settings.DB_URL, { max: 1 });
  const blocker = postgres(settings.DB_URL, { max: 1 });
  const observer = postgres(settings.DB_URL, { max: 1 });
  try {
    await blocker.begin(async (locked) => {
      await locked`select id from public.individuals where id=${b} for update`;
      const pending = victim
        .begin(REPEATABLE_READ, async (sql) => {
          await sql`set local statement_timeout='5s'`;
          await sql`select set_config('application_name',${name},true)`;
          await sql`set local role authenticated`;
          await sql`select set_config('request.jwt.claims',${JSON.stringify({ sub: ids.get(_userId(roles.owner)), role: "authenticated" })},true)`;
          await sql`select public.sync_apply(${sql.json(operation)})`;
        })
        .then(
          () => ({ code: "accepted" }),
          (error) => ({ code: error.code }),
        );
      let waiting = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        const [state] =
          await observer`select exists(select 1 from pg_stat_activity where application_name=${name} and wait_event_type='Lock') as waiting`;
        if (state.waiting) {
          waiting = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      if (!waiting) {
        assert.fail(
          `apply did not reach the row lock: ${(await pending).code}`,
        );
      }
      await locked`select id from public.individuals where id=${a} for update`;
      assert.deepEqual(await pending, { code: "40P01" });
    });
    const [result] = await db`select
      (select count(*)::int from private.sync_receipts where operation_id=${operation.operationId}) as receipts,
      (select count(*)::int from public.individuals where id in (${a},${b}) and name='deadlock edit') as edits`;
    assert.deepEqual(result, { receipts: 0, edits: 0 });
    assert.equal((await _apply("owner", operation)).body.status, "accepted");
  } finally {
    await victim.end();
    await blocker.end();
    await observer.end();
  }
});

/**
 * Fresh writable rows, in parent order. Real grants below decide which
 * actions to compare, including column-only writes and read-only children.
 */
async function _writeFixtures(sql) {
  const owner = ids.get(_userId(roles.owner));
  const profile = _fixtureId("c2300001-0000-4000-8000-000000000001");
  const dataset = _fixtureId("c2450001-0000-4000-8000-000000000001");
  const key = (name) => _fixtureId(`write-${name}`);
  const member = key("new-member");
  const listing = key("listing");
  const connection = key("connection");
  const account = key("sheet-account");
  // Only a foreign-key target. No connection leaves this local transaction.
  await sql`insert into public.tokens__google
    (user_id,expiry_date,google_account_id,google_email,access_token,refresh_token,scope)
    values (${owner},now(),${account},'local@test.dev','','','')`;
  await sql`insert into auth.users(id, email, aud, role)
    values (${member}, ${`sync-${member}@test.dev`}, 'authenticated', 'authenticated')`;
  await sql`insert into public.connections(id,workspace_id,connection_type,name)
    values (${connection},${workspaceId},'postgres','Test')`;
  await sql`insert into public.data_catalog_listings
    (id, display_name, organization1_name, access_kind, api_service,
      api_base_url, external_dataset_id, api_resource_id, api_resource_format,
      date_column_type_last_verified)
    values (${listing},'Example','Fixture','api_resource','socrata',
      'https://catalog.invalid',${listing},'r1','CSV',now())`;
  const owned = { owner_id: owner, owner_profile_id: profile };
  const attribute = {
    concept_id: key("concepts"),
    mapping_type: "dataset_column",
    is_label: false,
    is_identifier: false,
    is_array: false,
    allow_manual_edit: false,
    data_type: "varchar",
  };
  const fixtures = new Map();
  function add(table, data, edit) {
    const row = { id: key(table), ...data };
    if (scopes.get(table).scope.column && !scopes.get(table).scope.through) {
      row.workspace_id = workspaceId;
    }
    fixtures.set(table, { row, edit });
  }
  add(
    "workspaces",
    { owner_id: owner, name: "Example", slug: `sync-${randomUUID()}` },
    { name: "Changed" },
  );
  add("role_groups", { name: "Extra" }, { name: "Custom" });
  add(
    "role_group_app_roles",
    {
      role_group_id: key("role_groups"),
      app: "case_types",
      role: "viewer",
    },
    { role: "editor" },
  );
  add("user_groups", { name: "Extra", color: "red" }, { color: "green" });
  add("user_group_memberships", {
    user_group_id: key("user_groups"),
    user_id: owner,
  });
  add(
    "workspace_memberships",
    { user_id: member },
    { role_group_id: key("role_groups") },
  );
  add(
    "user_profiles",
    {
      membership_id: key("workspace_memberships"),
      user_id: member,
      full_name: "New",
      display_name: "New",
    },
    { display_name: "Changed" },
  );
  add(
    "workspace_invites",
    {
      invited_by: ids.get(_userId(roles.admin)),
      email: "invited@test.dev",
      role: "member",
      invite_status: "pending",
    },
    { role: "admin" },
  );
  add(
    "user_nux_progress",
    { user_id: owner, tutorial_key: "sample" },
    { status: "in_progress" },
  );
  add(
    "resource_shares",
    {
      resource_type: "dataset",
      resource_id: dataset,
      principal_type: "user",
      principal_id: ids.get(_userId(roles.viewer)),
      role: "viewer",
    },
    { role: "editor" },
  );
  for (const table of ["dashboards", "maps"]) {
    add(
      table,
      { ...owned, name: "Example", slug: randomUUID(), config: {} },
      { name: "Edited" },
    );
  }
  for (const table of ["data_dictionaries", "crosswalks"]) {
    add(table, { ...owned, name: "Example" }, { name: "Edited" });
  }
  add(
    "datasets",
    { ...owned, name: "Example", source_type: "csv_file" },
    { name: "Edited" },
  );
  add(
    "dataset_columns",
    {
      dataset_id: dataset,
      name: "Code",
      original_name: "Code",
      column_idx: 0,
      original_data_type: "text",
      data_type: "varchar",
      detected_data_type: "VARCHAR",
    },
    { description: "Edited" },
  );
  for (const [type, data, edit] of [
    ["csv_file", { size_in_bytes: "42", delimiter: "," }, { delimiter: "|" }],
    ["xlsx_file", { size_in_bytes: "42" }, { sheet_name: "Edited" }],
    [
      "pdf_file",
      { size_in_bytes: "42", regions: [], fingerprint: {} },
      { has_original_file: true },
    ],
    [
      "google_sheets",
      { google_account_id: account, google_document_id: "doc" },
      { rows_to_skip: 1 },
    ],
    [
      "open_data",
      { catalog_listing_id: listing },
      { catalog_listing_id: listing },
    ],
    [
      "postgres_table",
      {
        connection_id: connection,
        schema_name: "public",
        table_name: "example",
        relation_kind: "table",
      },
    ],
    ["virtual", { raw_sql: "select 1" }, { raw_sql: "select 2" }],
  ]) {
    const datasetId = randomUUID();
    await sql`insert into public.datasets (id,workspace_id,owner_id,owner_profile_id,name,source_type)
      values (${datasetId},${workspaceId},${owner},${profile},${type},${type})`;
    add(`datasets__${type}`, { dataset_id: datasetId, ...data }, edit);
  }
  add(
    "concepts",
    {
      owner_id: owner,
      name: "Example",
      default_status_id: key("default-status"),
      allow_manual_creation: true,
    },
    { name: "Edited" },
  );
  add(
    "concept_statuses",
    {
      concept_id: key("concepts"),
      name: "Next",
      color: "#ff0000",
      position: 1,
    },
    { name: "Updated" },
  );
  add(
    "concept_attributes",
    { ...attribute, is_label: true, is_identifier: true, name: "Attribute" },
    { name: "Edited" },
  );
  add(
    "attribute_mappings__dataset_column",
    {
      concept_attribute_id: key("concept_attributes"),
      dataset_id: dataset,
      dataset_column_id: key("dataset_columns"),
    },
    { value_picker_rule_type: "first" },
  );
  add(
    "attribute_mappings__manual_entry",
    {
      concept_attribute_id: key("manual-attribute"),
    },
    { concept_attribute_id: key("second-manual-attribute") },
  );
  add(
    "individuals",
    {
      concept_id: key("concepts"),
      status_id: key("default-status"),
      name: "Example",
      external_id: "test",
    },
    { name: "Edited" },
  );
  add(
    "comments",
    {
      author_user_id: owner,
      individual_id: key("individuals"),
      body: { type: "doc" },
      body_text: "Example",
    },
    { body_text: "Edited" },
  );
  add(
    "comment_reactions",
    {
      comment_id: key("comments"),
      user_id: owner,
      kind: "like",
    },
    { kind: "celebrate" },
  );
  add(
    "plugin_installations",
    {
      plugin_id: "test.example",
      installed_version: "1.0.0",
      installed_by: owner,
    },
    { is_enabled: false },
  );
  add("plugin_content_imports", {
    plugin_id: "test.example",
    content_id: "example",
    dataset_id: dataset,
    imported_by: owner,
  });
  add(
    "plugin_data_slot_bindings",
    {
      installation_id: key("plugin_installations"),
      slot_id: "example",
      source_type: "dataset",
      dataset_id: dataset,
    },
    { attribute_map: { code: "id" } },
  );
  add(
    "sync_replaced_versions",
    {
      table_id: "individuals",
      row_id: key("individuals"),
      field_name: "name",
      value: "Before",
      replacing_user_id: owner,
      operation_id: randomUUID(),
    },
    { reviewed_at: "2000-01-01T00:00:00Z" },
  );
  // The default status and case type reference each other.
  fixtures.get("concepts").companion = {
    table: "concept_statuses",
    key: key("default-status"),
    kind: "insert",
    data: {
      id: key("default-status"),
      workspace_id: workspaceId,
      concept_id: key("concepts"),
      name: "First",
      color: "#00ff00",
      position: 0,
    },
  };
  fixtures.get("concept_attributes").extraRows = [
    "manual-attribute",
    "second-manual-attribute",
  ].map((name) => ({
    ...attribute,
    id: key(name),
    name,
    workspace_id: workspaceId,
    mapping_type: "manual_entry",
  }));
  return fixtures;
}

/** Plain DML oracle using only identifiers from the fixture definitions. */
async function _directChange(sql, { table, kind, data, key }) {
  if (kind === "delete") {
    return sql`delete from public.${sql(table)} where id=${key}`;
  }
  const fields = Object.keys(data);
  const values = fields.map((field) => {
    const value = data[field];
    return typeof value === "object" || field === "value"
      ? sql.json(value)
      : value;
  });
  const parameters = fields.map((_, i) => `$${i + 1}`);
  const names = fields.map((field) => `"${field}"`);
  if (kind === "update") {
    const sets = names.map((name, i) => `${name}=${parameters[i]}`);
    return sql.unsafe(
      `update public."${table}" set ${sets} where id=$${values.length + 1}`,
      [...values, key],
    );
  }
  const assignments = fields
    .filter((name) => name !== "id")
    .map((name) => `"${name}"=excluded."${name}"`);
  const upsert =
    kind === "upsert" ? `on conflict(id) do update set ${assignments}` : "";
  return sql.unsafe(
    `insert into public."${table}" (${names}) values (${parameters}) ${upsert}`,
    values,
  );
}

/**
 * The reason `sync_apply` gives for each way ordinary DML refuses a write in
 * the inventory. A code without an entry here fails the comparison.
 */
const REFUSAL_REASONS = {
  // Ordinary UPDATE and DELETE skip a row that the caller cannot see, and one
  // they can see but not change. Neither path says which.
  "no rows": "unavailable",
  // A row policy, a missing column grant or a trigger's role check. An upsert
  // onto a hidden row raises this too, where an UPDATE would skip the row.
  42501: "forbidden",
  // A trigger's business rule.
  P0001: "constraint_violation",
};

/** Roll both paths back to precisely the same row, roles and trigger state. */
async function _compareWrite(transaction, role, changes) {
  const [{ table, kind, key }] = changes;
  const context = `${role} ${kind} ${table}`;
  const done = new Error("rollback comparison");
  async function run(direct) {
    let accepted = false;
    let reason;
    let rows = [];
    await transaction`savepoint comparison`;
    try {
      await transaction.savepoint(async (sql) => {
        await sql`set constraints all deferred`;
        await sql`set local role authenticated`;
        await sql`select set_config('request.jwt.claims',
          ${JSON.stringify({ sub: ids.get(_userId(roles[role])), role: "authenticated" })}, true)`;
        if (direct) {
          for (const change of changes) {
            accepted = (await _directChange(sql, change)).count === 1;
            if (!accepted) break;
          }
          await sql`set constraints all immediate`;
        } else {
          const operation = {
            contract: 1,
            workspaceId:
              scopes.get(table).scope === "account" ? null : workspaceId,
            operationId: randomUUID(),
            changes,
          };
          const [{ reply }] =
            await sql`select public.sync_apply(${sql.json(operation)}) as reply`;
          assert.ok(["accepted", "refused"].includes(reply.status), context);
          accepted = reply.status === "accepted";
          reason = reply.reason;
          rows = reply.rows?.[table] ?? [];
        }
        const read =
          await sql`select to_jsonb(t) as row from public.${sql(table)} t where id=${key}`;
        const visible = _wireRows(
          table,
          read.map(({ row }) => row),
        );
        if (accepted && !direct) {
          assert.ok(
            isDeepStrictEqual(rows, visible),
            `${context}: reply equals current read`,
          );
        }
        rows = visible;
        // Review timestamps come from clock_timestamp() independently
        // on both paths.
        if (table === "sync_replaced_versions" && rows[0]?.reviewed_at) {
          rows[0].reviewed_at = true;
        }
        throw done;
      });
    } catch (error) {
      if (error !== done) {
        if (direct && ["42501", "23514", "P0001"].includes(error.code)) {
          return { accepted: false, code: error.code };
        }
        throw new Error(
          `${context} ${direct ? "direct" : "apply"}: ${error.code ?? "invalid result"} ${error.constraint_name ?? ""}`,
        );
      }
    } finally {
      // Release nested savepoints as well as rolling back each comparison.
      await transaction`release savepoint comparison`;
    }
    return accepted ? { accepted, rows } : { accepted, reason };
  }
  const ordinary = await run(true);
  const applied = await run(false);
  assert.equal(
    applied.accepted,
    ordinary.accepted,
    `${context}: decision matches ordinary DML`,
  );
  if (!ordinary.accepted) {
    const refusal = ordinary.code ?? "no rows";
    assert.ok(
      Object.hasOwn(REFUSAL_REASONS, refusal),
      `${context}: ordinary ${refusal} has an expected reason`,
    );
    assert.equal(
      applied.reason,
      REFUSAL_REASONS[refusal],
      `${context}: reason matches ordinary ${refusal}`,
    );
  }
  const fields = Object.keys(ordinary.rows?.[0] ?? {}).filter(
    (field) =>
      !isDeepStrictEqual(applied.rows?.[0]?.[field], ordinary.rows[0][field]),
  );
  assert.ok(
    isDeepStrictEqual(applied.rows, ordinary.rows),
    `${context}: current rows differ in ${fields}`,
  );
  return ordinary;
}

test("apply inventory matches ordinary writes for every eligible table and role", async (t) => {
  const done = new Error("rollback write inventory");
  await assert.rejects(
    db.begin(REPEATABLE_READ, async (sql) => {
      const fixtures = await _writeFixtures(sql);
      const inventory = await sql`
      select relname as relation, has_any_column_privilege('authenticated',oid,'INSERT') as can_insert,
        has_any_column_privilege('authenticated',oid,'UPDATE') as can_update,
        has_table_privilege('authenticated',oid,'DELETE') as can_delete
      from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p')
        and has_any_column_privilege('authenticated',oid,'SELECT')
        and (has_any_column_privilege('authenticated',oid,'INSERT,UPDATE')
          or has_table_privilege('authenticated',oid,'DELETE'))`;
      // The pull inventory marks these as excluded from offline copies. People
      // may save publish settings, but only online. Browser tracking, provider
      // credentials and telemetry are not edits.
      const excluded = [
        "data_pages__publish_settings",
        "dexie_dbs",
        "tokens__google",
        "usage_analytics_events",
      ];
      assert.deepEqual(
        inventory.map(({ relation }) => relation).sort(),
        [...fixtures.keys(), ...excluded].sort(),
      );
      let comparisons = 0;
      let successes = 0;
      for (const [table, { row, edit, companion, extraRows }] of fixtures) {
        const grants = inventory.find(({ relation }) => relation === table);
        const insert = { table, key: row.id, kind: "insert", data: row };
        const create = companion ? [insert, companion] : [insert];
        async function compare(changes, refusal) {
          let accepted = 0;
          const denials = new Set();
          for (const role of Object.keys(roles)) {
            const result = await _compareWrite(sql, role, changes);
            if (result.accepted) accepted++;
            else denials.add(result.code ?? "no rows");
            comparisons++;
          }
          successes += accepted;
          const context = `${table} ${changes[0].kind}`;
          if (refusal) {
            assert.equal(accepted, 0, context);
            assert.ok(denials.has(refusal), `${context} reaches ${refusal}`);
          } else {
            assert.ok(
              accepted > 0,
              `${context} needs an allowed example (${[...denials]})`,
            );
          }
        }
        if (grants.can_insert) await compare(create);
        await sql`set constraints all deferred`;
        for (const change of create) await _directChange(sql, change);
        if (table === "workspaces") {
          await sql`insert into public.workspace_memberships (workspace_id,user_id) values (${row.id},${row.owner_id})`;
        }
        for (const data of extraRows ?? [])
          await _directChange(sql, { ...insert, data });
        if (grants.can_update) {
          assert.ok(edit, `${table} needs an update fixture`);
          const from = Object.fromEntries(
            Object.keys(edit).map((field) => [field, row[field] ?? null]),
          );
          await compare([
            { table, kind: "update", key: row.id, from, data: edit },
          ]);
        }
        if (grants.can_insert && grants.can_update) {
          // Full-row upserts also update immutable parent columns on these
          // two tables. Ordinary INSERT and the permitted column UPDATE both
          // have positive examples above.
          const restricted = ["comments", "plugin_data_slot_bindings"].includes(
            table,
          );
          await compare(
            [
              {
                ...insert,
                kind: "upsert",
                from: row,
                data: { ...row, ...edit },
              },
            ],
            restricted ? "42501" : undefined,
          );
        }
        if (table === "concept_attributes") {
          // The ordinary label trigger refuses the last label being unset.
          await compare(
            [
              {
                table,
                key: row.id,
                kind: "update",
                from: { is_label: true },
                data: { is_label: false },
              },
            ],
            "P0001",
          );
        }
        if (table === "dashboards") {
          await compare(
            [{ table, key: row.id, kind: "delete", from: row }],
            "no rows",
          );
          await sql`update public.dashboards
          set snapshot_transition_kind='delete',snapshot_transition_revision=gen_random_uuid(),
            snapshot_transition_prior_revision=snapshot_revision,snapshot_transition_prior_visibility=visibility
          where id=${row.id}`;
        }
        if (grants.can_delete) {
          // Ordinary DELETE reaches no workspace for these identities,
          // including the member who owns the newly created workspace.
          await compare(
            [{ table, key: row.id, kind: "delete", from: row }],
            table === "workspaces" ? "no rows" : undefined,
          );
        }
      }
      // A case type editor can rename a record, but the status trigger
      // additionally requires the Case Records role.
      const group = fixtures.get("role_groups").row.id;
      await sql`update public.role_group_app_roles set role='editor' where role_group_id=${group}`;
      await sql`update public.workspace_memberships set role_group_id=${group}
      where workspace_id=${workspaceId} and user_id=${ids.get(_userId(roles.editor))}`;
      const individual = fixtures.get("individuals").row;
      const update = {
        table: "individuals",
        key: individual.id,
        kind: "update",
      };
      assert.ok(
        (
          await _compareWrite(sql, "editor", [
            {
              ...update,
              from: { name: individual.name },
              data: { name: "Allowed" },
            },
          ])
        ).accepted,
      );
      const statusEdit = await _compareWrite(sql, "editor", [
        {
          ...update,
          from: { status_id: individual.status_id },
          data: { status_id: fixtures.get("concept_statuses").row.id },
        },
      ]);
      assert.deepEqual(statusEdit, { accepted: false, code: "42501" });
      t.diagnostic(
        `${fixtures.size} tables × ${Object.keys(roles).length} roles, ${comparisons} writes, ${successes} accepted`,
      );
      throw done;
    }),
    (error) => {
      if (error !== done) throw error;
      return true;
    },
  );
});

/**
 * A clean local database exposes only the host's Supabase identity contract.
 */
test("assembled kit installs without app tables or deletion hooks and replays as caller", async () => {
  const name = `sync_test_${randomUUID().replaceAll("-", "")}`;
  const endpoint = new URL(settings.DB_URL);
  endpoint.pathname = `/${name}`;
  await db`create database ${db(name)} template template0`;
  const clean = postgres(endpoint.href, { max: 1, onnotice: () => {} });
  try {
    await clean.unsafe(`
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid
      $$;
      grant usage on schema public, auth to authenticated;
      create table public.notes(id uuid primary key, title text not null);
      grant select,insert,update,delete on public.notes to authenticated;
    `);
    // Supabase projects can grant table DML to every API role by default.
    await clean.unsafe(`alter default privileges in schema public
      grant all on tables to anon,authenticated,service_role`);
    await clean.unsafe(assembleKit(process.cwd()));
    const [permissions] = await clean`select
      has_table_privilege('anon','public.sync_replaced_versions','SELECT') as anonymous,
      has_column_privilege('authenticated','public.sync_replaced_versions','value','UPDATE') as rewrite,
      has_column_privilege('authenticated','public.sync_replaced_versions','reviewed_at','UPDATE') as review`;
    assert.deepEqual(permissions, {
      anonymous: false,
      rewrite: false,
      review: true,
    });
    const caller = randomUUID();
    const key = randomUUID();
    const operationId = randomUUID();
    const operation = {
      contract: 1,
      workspaceId: null,
      operationId,
      changes: [
        { table: "notes", key, kind: "insert", data: { title: "First" } },
      ],
    };
    await clean`insert into auth.users values (${caller})`;
    await clean.begin(REPEATABLE_READ, async (sql) => {
      await sql`set local role authenticated`;
      await sql`select set_config('request.jwt.claims',${JSON.stringify({ sub: caller })},true)`;
      const apply = async (body) => {
        const [result] =
          await sql`select public.sync_apply(${sql.json(body)}) as reply`;
        return result.reply;
      };
      const first = await apply(operation);
      assert.deepEqual(first, {
        status: "accepted",
        operationId,
        rows: { notes: [{ id: key, title: "First" }] },
      });
      await sql`update public.notes set title='Current' where id=${key}`;
      assert.equal((await apply(operation)).rows.notes[0].title, "Current");
      const [identity] = await sql`select server_id from private.sync_state`;
      const [pull] = await sql`select public.sync_pull(${sql.json({
        contract: 1,
        workspaceId: null,
        serverId: identity.server_id,
        groups: {
          notes: { scope: "account", columns: ["id", "title"], digests: {} },
        },
        keys: { notes: {} },
      })}) as reply`;
      assert.equal(pull.reply.changes.notes[0].row.title, "Current");
      const remove = {
        ...operation,
        operationId: randomUUID(),
        changes: [
          { table: "notes", kind: "delete", key, from: { title: "Current" } },
        ],
      };
      assert.equal((await apply(remove)).status, "accepted");
      // Without a deletion hook, the first answer and its repeat both say only
      // that the record is not available.
      const missing = { ...remove, operationId: randomUUID() };
      for (const reply of [await apply(missing), await apply(missing)]) {
        assert.deepEqual(reply, {
          ...examples.applyRefusedResponse,
          operationId: missing.operationId,
        });
      }
      for (const invoke of [
        (tx) =>
          tx`select private.sync_receipts__claim(${operationId},repeat('0',64))`,
        (tx) =>
          tx`select private.sync_receipts__settle(${operationId},repeat('0',64),'accepted')`,
      ]) {
        await assert.rejects(
          sql.savepoint(invoke),
          (error) => error.code === "42501",
        );
      }
    });
    const [receipt] =
      await clean`select count(*)::int as settled from private.sync_receipts
      where user_id=${caller} and operation_id=${operationId} and status='accepted'`;
    assert.equal(receipt.settled, 1);
  } finally {
    await clean.end();
    await db`drop database ${db(name)}`;
  }
});

async function _waitForBlockedApply(observer, writer) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const [state] = await observer`select exists(
      select 1 from pg_stat_activity where datname=current_database()
        and wait_event_type='Lock' and ${writer} = any(pg_blocking_pids(pid))
    ) as blocked`;
    if (state.blocked) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("apply never reached the concurrent write");
}

/**
 * Hold an ordinary write open until PostgreSQL confirms that the apply waits
 * for it, then commit the write. By default the apply makes one attempt on its
 * own connection, so the first answer is visible before any transport repeats
 * the transaction. Pass `send` to deliver the operation another way.
 */
async function _applyDuringWrite({
  writeAs,
  write,
  applyAs,
  operation,
  send = (connection) => _applyDirectly(applyAs, operation, { connection }),
}) {
  const observer = postgres(settings.DB_URL, { max: 1 });
  const caller = postgres(settings.DB_URL, { max: 1 });
  let pending;
  try {
    await _asCaller(writeAs, async (sql) => {
      const rows = await write(sql);
      assert.equal(rows.length, 1, "ordinary write reaches the target");
      pending = send(caller);
      await _waitForBlockedApply(observer, rows[0].writer);
    });
    return await pending;
  } finally {
    await Promise.allSettled([pending]);
    await caller.end();
    await observer.end();
  }
}

/** The first attempt stores nothing and says nothing about the records. */
async function _assertStoredNothing({ reply, error }, operation, contents) {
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
  assert.deepEqual(await _storedBy(operation), {
    receipts: 0,
    writers: 0,
    replacements: 0,
  });
}

async function _meetMembershipEdit(onlyIfUnchanged) {
  const workspace = randomUUID();
  const key = randomUUID();
  const admin = ids.get(_userId(roles.admin));
  const viewer = ids.get(_userId(roles.viewer));
  try {
    await db`insert into public.workspaces (id,owner_id,name,slug)
      values (${workspace},${admin},'Membership check',${workspace})`;
    await db`insert into public.workspace_memberships (id,workspace_id,user_id,role_group_id)
      select gen_random_uuid(),${workspace},${admin},id from public.role_groups
      where workspace_id=${workspace} and name='Global Admin'`;
    await db`insert into public.workspace_memberships (id,workspace_id,user_id,role_group_id)
      select ${key},${workspace},${viewer},id from public.role_groups
      where workspace_id=${workspace} and name='Global Viewer'`;
    const [{ id: editorGroup }] = await db`select id from public.role_groups
      where workspace_id=${workspace} and name='Global Editor'`;

    const read = async () => {
      const [membership] = await _asCaller(
        "viewer",
        (sql) => sql`
        select to_jsonb(m) as row from public.workspace_memberships m where id=${key}`,
      );
      return membership?.row;
    };
    const remove = (from) => ({
      contract: 1,
      workspaceId: workspace,
      operationId: randomUUID(),
      changes: [
        {
          table: "workspace_memberships",
          key,
          kind: "delete",
          onlyIfUnchanged,
          from,
        },
      ],
    });
    const original = remove(await read());
    if (!onlyIfUnchanged) {
      // A stale field forces replacement metadata to be prepared before
      // the blocked delete, so the retry also tests its rollback.
      original.changes[0].from.role_group_id = randomUUID();
    }
    const rollback = new Error("roll back ordinary delete");
    await assert.rejects(
      _asCaller("viewer", async (sql) => {
        const edit = await sql`update public.workspace_memberships
        set role_group_id=${editorGroup} where id=${key}`;
        assert.equal(
          edit.count,
          0,
          "the viewer cannot update their membership",
        );
        const deleted =
          await sql`delete from public.workspace_memberships where id=${key}`;
        assert.equal(
          deleted.count,
          1,
          "the viewer can delete their own membership",
        );
        throw rollback;
      }),
      (error) => error === rollback,
    );

    const first = await _applyDuringWrite({
      writeAs: "admin",
      write: (
        sql,
      ) => sql`update public.workspace_memberships set role_group_id=${editorGroup}
        where id=${key} returning pg_backend_pid() as writer`,
      applyAs: "viewer",
      operation: original,
    });
    await _assertStoredNothing(first, original, [editorGroup, key]);
    const current = await read();
    assert.equal(
      current?.role_group_id,
      editorGroup,
      "the newer membership remains",
    );

    const second = await _applyUntilSettled("viewer", original);
    if (onlyIfUnchanged) {
      assert.deepEqual(second.body, {
        operationId: original.operationId,
        status: "refused",
        reason: "changed",
      });
      assert.deepEqual(
        (await _apply("viewer", original)).body,
        second.body,
        "the refusal replays",
      );
      const fresh = await _applyUntilSettled("viewer", remove(current));
      assert.equal(
        fresh.body.status,
        "accepted",
        "the viewer can still self-delete",
      );
    } else {
      assert.equal(
        second.body.status,
        "accepted",
        "the viewer can still self-delete",
      );
      const versions =
        await db`select value->>'role_group_id' as role from public.sync_replaced_versions
        where operation_id=${original.operationId} and field_name='$row'`;
      assert.deepEqual(
        [...versions],
        [{ role: editorGroup }],
        "retry retains the actual deleted version",
      );
    }
    assert.equal(await read(), undefined);
  } finally {
    await db`delete from public.workspaces where id=${workspace}`;
  }
}

test("apply: strict self-delete never removes a membership edited meanwhile", () =>
  _meetMembershipEdit(true));

test("apply: self-delete retains the membership version it actually removed", () =>
  _meetMembershipEdit(false));

test("apply: kept versions go with their workspace", async () => {
  const workspace = randomUUID();
  const group = randomUUID();
  const right = randomUUID();
  const admin = ids.get(_userId(roles.admin));
  try {
    await db`insert into public.workspaces (id,owner_id,name,slug)
      values (${workspace},${admin},'Kept versions',${workspace})`;
    await db`insert into public.workspace_memberships (workspace_id,user_id,role_group_id)
      select ${workspace},${admin},id from public.role_groups
      where workspace_id=${workspace} and name='Global Admin'`;
    await db`insert into public.role_groups (id,workspace_id,name)
      values (${group},${workspace},'Custom')`;
    await db`insert into public.role_group_app_roles (id,role_group_id,app,role)
      values (${right},${group},'data_sources','viewer')`;

    const operationIds = [];
    for (const scope of [workspace, null, workspaceId, randomUUID()]) {
      const operationId = randomUUID();
      const { body } = await _applyUntilSettled("admin", {
        contract: 1,
        workspaceId: scope,
        operationId,
        changes: [
          {
            table: "role_group_app_roles",
            key: right,
            kind: "update",
            from: { role: "admin" },
            data: { role: operationIds.length % 2 ? "viewer" : "editor" },
          },
          {
            table: "workspaces",
            key: workspace,
            kind: "update",
            from: { name: "Older" },
            data: { name: `Renamed ${operationIds.length}` },
          },
        ],
      });
      assert.equal(body.status, "accepted");
      operationIds.push(operationId);
    }
    const kept = await db`select id, table_id, workspace_id
      from public.sync_replaced_versions where operation_id in ${db(operationIds)}`;
    assert.equal(kept.length, operationIds.length * 2);
    assert.ok(kept.every((version) => version.workspace_id === workspace));

    const pulled = await _pull("admin", _envelope("sync_replaced_versions"));
    const received = new Set(
      pulled.changes.sync_replaced_versions.map(({ key }) => key),
    );
    assert.ok(
      kept.every(({ id }) => received.has(id)),
      "an account pull still returns them",
    );

    await db`delete from public.workspaces where id=${workspace}`;
    const remaining = await db`select id from public.sync_replaced_versions
      where operation_id in ${db(operationIds)}`;
    assert.equal(remaining.length, 0);
  } finally {
    await db`delete from public.workspaces where id=${workspace}`;
  }
});

test("apply: upsert retries after an ordinary same-key insert and keeps the inserted value", async () => {
  const record = await _seedApplyCase();
  const key = randomUUID();
  const data = {
    id: key,
    workspace_id: workspaceId,
    concept_id: record.concept,
    status_id: record.status,
    external_id: key,
    name: "Offline change",
  };
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: record.id,
        kind: "update",
        from: { name: "Earlier value" },
        data: { name: "Batch change" },
      },
      {
        table: "individuals",
        key,
        kind: "upsert",
        from: { name: "Earlier value" },
        data,
      },
    ],
  };
  const first = await _applyDuringWrite({
    writeAs: "editor",
    write: (
      sql,
    ) => sql`insert into public.individuals ${sql({ ...data, name: "Ordinary insert" })}
      returning pg_backend_pid() as writer`,
    applyAs: "owner",
    operation,
  });
  const readName = async (id) => {
    const [row] = await _asCaller(
      "owner",
      (sql) => sql`select name from public.individuals where id=${id}`,
    );
    return row?.name;
  };
  await _assertStoredNothing(first, operation, [
    "Ordinary insert",
    "Offline change",
    "Batch change",
  ]);
  assert.equal(
    await readName(key),
    "Ordinary insert",
    "the unobserved insert survives the first attempt",
  );
  assert.equal(
    await readName(record.id),
    "Apply record",
    "the earlier write rolls back",
  );

  const { body } = await _applyUntilSettled("owner", operation);
  assert.equal(body.status, "accepted");
  assert.equal(await readName(key), data.name);
  assert.equal(await readName(record.id), "Batch change");
  assert.deepEqual(
    (await _apply("owner", operation)).body,
    body,
    "the accepted batch replays",
  );
  const versions = await _asCaller(
    "owner",
    (sql) => sql`select field_name, value
    from public.sync_replaced_versions where operation_id=${operation.operationId} and row_id=${key}`,
  );
  assert.deepEqual(
    [...versions],
    [{ field_name: "name", value: "Ordinary insert" }],
  );
});

/** A case with one comment by the editor, as the deleting admin reads it. */
async function _seedCommentedCase() {
  const record = await _seedApplyCase();
  const comment = randomUUID();
  await _asCaller(
    "editor",
    (sql) =>
      sql`insert into public.comments ${sql({
        id: comment,
        workspace_id: workspaceId,
        individual_id: record.id,
        body: { type: "doc" },
        body_text: "Original comment",
      })}`,
  );
  const [observed] = await _asCaller(
    "admin",
    (sql) => sql`select
    (select to_jsonb(i) from public.individuals i where id=${record.id}) as from,
    (select encode(sha256(convert_to(jsonb_agg(to_jsonb(c) order by to_jsonb(c)::text collate "C")::text,'UTF8')),'hex')
      from public.comments c where individual_id=${record.id}) as digest`,
  );
  const remove = (onlyIfUnchanged) => ({
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: record.id,
        kind: "delete",
        onlyIfUnchanged,
        from: observed.from,
        children: [
          {
            table: "comments",
            column: "individual_id",
            digest: observed.digest,
          },
        ],
      },
    ],
  });
  return { record, comment, remove };
}

async function _countCases({ record }) {
  const [{ cases }] =
    await db`select count(*)::int as cases from public.individuals where id=${record.id}`;
  return cases;
}

const NEWER_TEXT = "Newer words";
const commentWrites = {
  edited:
    ({ comment }) =>
    (sql) =>
      sql`update public.comments set body_text=${NEWER_TEXT}
    where id=${comment} returning pg_backend_pid() as writer`,
  added:
    ({ record }) =>
    (sql) =>
      sql`insert into public.comments ${sql({
        id: randomUUID(),
        workspace_id: workspaceId,
        individual_id: record.id,
        body: { type: "doc" },
        body_text: NEWER_TEXT,
      })} returning pg_backend_pid() as writer`,
  "given a reaction":
    ({ comment }) =>
    (sql) =>
      sql`insert into public.comment_reactions
    (comment_id,workspace_id,kind) values (${comment},${workspaceId},'like')
    returning pg_backend_pid() as writer`,
};
for (const [event, outcome] of [
  ["edited", "changed"],
  ["added", "changed"],
  // The request names the comments it saw. It says nothing about reactions.
  ["given a reaction", "accepted"],
]) {
  test(`apply: strict case delete meets another person's comment being ${event}`, async () => {
    const seeded = await _seedCommentedCase();
    const operation = seeded.remove(true);
    const first = await _applyDuringWrite({
      writeAs: "editor",
      write: commentWrites[event](seeded),
      applyAs: "admin",
      operation,
    });
    await _assertStoredNothing(first, operation, [
      NEWER_TEXT,
      "Original comment",
      "Apply record",
    ]);
    assert.equal(
      await _countCases(seeded),
      1,
      "the case stays after the first attempt",
    );
    const { body } = await _applyUntilSettled("admin", operation);
    assert.equal(body.reason ?? body.status, outcome);
    assert.equal(await _countCases(seeded), outcome === "accepted" ? 0 : 1);
  });

  test(`apply over REST: strict case delete is ${outcome} when a comment is ${event} meanwhile`, async (t) => {
    const seeded = await _seedCommentedCase();
    const operation = seeded.remove(true);
    // PostgREST can repeat the transaction itself. Check only the outcome.
    const { attempts, body } = await _applyDuringWrite({
      writeAs: "editor",
      write: commentWrites[event](seeded),
      operation,
      send: () => _applyUntilSettled("admin", operation),
    });
    assert.equal(body.reason ?? body.status, outcome);
    assert.equal(await _countCases(seeded), outcome === "accepted" ? 0 : 1);
    t.diagnostic(`${attempts} request(s)`);
  });
}

for (const event of ["edited", "added"]) {
  test(`apply: ordinary case delete keeps the text of a comment being ${event}`, async () => {
    const seeded = await _seedCommentedCase();
    const operation = seeded.remove(false);
    const first = await _applyDuringWrite({
      writeAs: "editor",
      write: commentWrites[event](seeded),
      applyAs: "admin",
      operation,
    });
    await _assertStoredNothing(first, operation, [
      NEWER_TEXT,
      "Original comment",
      "Apply record",
    ]);
    const { body } = await _applyUntilSettled("admin", operation);
    assert.equal(body.status, "accepted");
    const [kept] =
      await db`select jsonb_path_query_array(value,'$[*].body_text') as texts
      from public.sync_replaced_versions
      where operation_id=${operation.operationId} and field_name='children:comments'`;
    assert.ok(
      kept.texts.includes(NEWER_TEXT),
      "the newer text is kept with the deleted case",
    );
  });
}

test("apply: two different edits of one record both survive", async () => {
  const { id } = await _seedApplyCase();
  const assignee = ids.get(_userId(roles.editor));
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: id,
        kind: "update",
        from: { name: "Apply record" },
        data: { name: "Renamed" },
      },
    ],
  };
  const first = await _applyDuringWrite({
    writeAs: "editor",
    write: (sql) => sql`update public.individuals set assigned_to=${assignee}
      where id=${id} returning pg_backend_pid() as writer`,
    applyAs: "owner",
    operation,
  });
  await _assertStoredNothing(first, operation, [
    "Renamed",
    "Apply record",
    assignee,
  ]);
  assert.equal(
    (await _applyUntilSettled("owner", operation)).body.status,
    "accepted",
  );
  const [row] =
    await db`select name, assigned_to from public.individuals where id=${id}`;
  assert.deepEqual({ ...row }, { name: "Renamed", assigned_to: assignee });
  assert.deepEqual(await _storedBy(operation), {
    receipts: 1,
    writers: 1,
    replacements: 0,
  });
});

test("apply: unrelated edits do not meet over an expired version", async () => {
  const [held, waiting, late] = await Promise.all([
    _seedApplyCase(),
    _seedApplyCase(),
    _seedApplyCase(),
  ]);
  const seedExpired = async () => {
    const id = randomUUID();
    await db.begin(async (sql) => {
      await sql`alter table public.sync_replaced_versions disable trigger tr__sync_replaced_versions__review`;
      await sql`insert into public.sync_replaced_versions
        (id,workspace_id,table_id,row_id,field_name,value,replacing_user_id,operation_id,reviewed_at)
        values (${id},${workspaceId},'individuals',${held.id},'name','"Expired"',
          ${ids.get(_userId(roles.owner))},${randomUUID()},now()-interval '31 days')`;
      await sql`alter table public.sync_replaced_versions enable trigger tr__sync_replaced_versions__review`;
    });
    return id;
  };
  const rename = ({ id }) => ({
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: id,
        kind: "update",
        data: { name: "Unrelated edit" },
      },
    ],
  });
  const first = postgres(settings.DB_URL, { max: 1 });
  const second = postgres(settings.DB_URL, { max: 1 });
  try {
    // The first edit is still removing the expired version.
    const expired = await seedExpired();
    await _asCaller(
      "owner",
      async (sql) => {
        const [{ reply }] =
          await sql`select public.sync_apply(${sql.json(rename(held))}) as reply`;
        assert.equal(reply.status, "accepted");
        const { reply: other } = await _applyDirectly(
          "editor",
          rename(waiting),
          { connection: second },
        );
        assert.equal(
          other?.status,
          "accepted",
          "the second edit skips the version being removed",
        );
      },
      { connection: first, isolation: REPEATABLE_READ },
    );
    const remaining =
      await db`select id from public.sync_replaced_versions where id=${expired}`;
    assert.equal(remaining.length, 0);

    // The second edit started before the version was removed.
    await seedExpired();
    await _asCaller(
      "editor",
      async (sql) => {
        await sql`select count(*) from public.individuals where id=${late.id}`;
        const { reply } = await _applyDirectly("owner", rename(held), {
          connection: first,
        });
        assert.equal(reply?.status, "accepted");
        const [{ reply: other }] =
          await sql`select public.sync_apply(${sql.json(rename(late))}) as reply`;
        assert.equal(
          other.status,
          "accepted",
          "a version removed meanwhile does not stop the edit",
        );
      },
      { connection: second, isolation: REPEATABLE_READ },
    );
  } finally {
    await first.end();
    await second.end();
  }
});

test("apply: a direct read committed caller is refused before anything is stored", async () => {
  const { id } = await _seedApplyCase();
  const operation = {
    contract: 1,
    workspaceId,
    operationId: randomUUID(),
    changes: [
      {
        table: "individuals",
        key: id,
        kind: "update",
        data: { name: "Weaker isolation" },
      },
    ],
  };
  const { error } = await _applyDirectly("owner", operation, {
    isolation: "isolation level read committed",
  });
  assert.equal(error?.code, "25000");
  assert.deepEqual(await _storedBy(operation), {
    receipts: 0,
    writers: 0,
    replacements: 0,
  });
  const strictest = await _applyDirectly("owner", operation, {
    isolation: "isolation level serializable",
  });
  assert.equal(
    strictest.reply?.status,
    "accepted",
    "stronger isolation is allowed",
  );
});

for (const onlyIfUnchanged of [true, false]) {
  test(`apply: a record added and edited after the save started keeps its text (strict: ${onlyIfUnchanged})`, async () => {
    const [key, later] = [randomUUID(), randomUUID()].sort();
    const record = await _seedApplyCase(later);
    const inserted = {
      id: key,
      workspace_id: workspaceId,
      concept_id: record.concept,
      status_id: record.status,
      external_id: key,
      name: "Late insert",
      created_at: "2026-01-02T03:04:05Z",
      updated_at: "2026-01-02T03:04:05Z",
      assigned_to: null,
      missing_from_source_at: null,
    };
    const operation = {
      contract: 1,
      workspaceId,
      operationId: randomUUID(),
      changes: [
        {
          table: "individuals",
          key,
          kind: "update",
          onlyIfUnchanged,
          from: inserted,
          data: { name: "Offline change" },
        },
      ],
    };
    const caller = postgres(settings.DB_URL, { max: 1 });
    try {
      await _asCaller(
        "owner",
        async (sql) => {
          // The first statement fixes the moment this whole save works from.
          await sql`select count(*) from public.individuals where id=${key}`;
          await _asCaller(
            "editor",
            (other) => other`insert into public.individuals ${other(inserted)}`,
          );
          await _asCaller(
            "editor",
            (other) =>
              other`update public.individuals set name='Concurrent edit' where id=${key}`,
          );
          const [{ reply }] =
            await sql`select public.sync_apply(${sql.json(operation)}) as reply`;
          assert.deepEqual(reply, {
            operationId: operation.operationId,
            status: "refused",
            reason: "unavailable",
            change: 0,
          });
        },
        { connection: caller, isolation: REPEATABLE_READ },
      );
    } finally {
      await caller.end();
    }
    const [row] = await db`select name from public.individuals where id=${key}`;
    assert.equal(row.name, "Concurrent edit");
    assert.deepEqual(await _storedBy(operation), {
      receipts: 1,
      writers: 0,
      replacements: 0,
    });
  });
}
