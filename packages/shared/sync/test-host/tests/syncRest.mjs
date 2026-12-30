/** Signed-in public pull parity, wire examples and live writer comparisons. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import postgres from "postgres";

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
const roles = { owner: 1, viewer: 2, editor: 3, stranger: 4, admin: 6, singleShare: 7 };
const tokens = {};
const ids = new Map();
const scopes = new Map();
const decimalFields = new Map();
const fixture = readFileSync("supabase/tests/database/sync/pull.test.sql", "utf8");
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
  return { status: result.status, body: JSON.parse(raw), bytes: Buffer.byteLength(raw) };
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
  const reply = await _request("/rest/v1/rpc/sync_pull", { p_request: request }, tokens[role]);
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
    const session = await _request("/auth/v1/token?grant_type=password", passwords[role]);
    assert.equal(session.status, 200, "local password sign-in");
    tokens[role] = session.body.access_token;
  }
  const hello = await _pull("owner", _envelope("comments", {}, { serverId: null }));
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
        value !== null && decimalFields.get(table).includes(name) ? String(value) : value,
      ]),
    ),
  );
}

function _sorted(rows) {
  return rows.toSorted((a, b) =>
    JSON.stringify(a, Object.keys(a).sort()).localeCompare(JSON.stringify(b, Object.keys(b).sort())),
  );
}

for (const role of Object.keys(roles)) {
  test(`${role}: public pull matches ordinary reads of all 60 tables`, async () => {
    assert.equal(scopes.size, 60);
    for (const [table, { columns, scope }] of scopes) {
      const query = new URLSearchParams({ select: columns.join(",") });
      if (scope.through) {
        const parent = {
          role_group_id: "role_groups",
          user_group_id: "user_groups",
          map_id: "maps",
        }[scope.through[0]];
        const parents = await _request(
          `/rest/v1/${parent}?select=id&workspace_id=eq.${workspaceId}`,
          undefined,
          tokens[role],
        );
        assert.equal(parents.status, 200);
        const keys = parents.body.map(({ id }) => id);
        query.set(scope.through[0], keys.length ? `in.(${keys.join(",")})` : "is.null");
      } else if (scope.column) {
        query.set(scope.column, `eq.${workspaceId}`);
      }
      const normal = await _request(`/rest/v1/${table}?${query}`, undefined, tokens[role]);
      assert.equal(normal.status, 200, `ordinary ${table} read`);
      const reply = await _pull(role, _envelope(table));
      assert.equal(reply.complete, true, `complete ${table} comparison`);
      const rows = reply.changes[table].map((entry) => entry.row);
      assert.ok(
        isDeepStrictEqual(_sorted(rows), _sorted(_wireRows(table, normal.body))),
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
          isDeepStrictEqual(_sorted(mappings), _sorted(_wireRows(table, rpc.body))),
          "complete mappings RPC matches pull for empty, mixed and hidden layouts",
        );
        if (role === "viewer") {
          const layoutIds = new Set(mappings.map((row) => row.layout_id));
          assert.ok(layoutIds.has(_fixtureId("c2710004-0000-4000-8000-000000000004")), "empty");
          assert.ok(layoutIds.has(_fixtureId("c2710002-0000-4000-8000-000000000002")), "mixed");
          assert.ok(!layoutIds.has(_fixtureId("c2710003-0000-4000-8000-000000000003")), "hidden");
        }
      }
    }
  });
}

test("unsigned REST pull is rejected", async () => {
  const result = await _request("/rest/v1/rpc/sync_pull", { p_request: _envelope("crosswalks") });
  assert.ok([401, 403].includes(result.status));
});

test("shared pull examples match both signed-in replies for a stale comment", async () => {
  const { pullRequest, pullContinuationRequest } = examples;
  // The reader holds a comment from a workspace they can no longer see.
  for (const [request, expected] of [
    [pullRequest, examples.pullResponse],
    [pullContinuationRequest, examples.pullCompleteResponse],
  ]) {
    const reply = await _pull("stranger", { ...request, workspaceId, serverId });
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
  assert.deepEqual(entries.map(({ key }) => _group(key)), entries.map(({ group }) => group));
  assert.equal(_digest(entries.toReversed()), digest);
  const digests = Object.fromEntries(entries.map(({ group }) => [group, "0".repeat(64)]));
  const keys = Object.fromEntries(entries.map(({ key, version }) => [key, version]));
  const request = _envelope("comments", keys);
  request.groups.comments = { ...request.groups.comments, digests };
  const reply = await _pull("viewer", request);
  assert.equal(reply.complete, true);
  assert.deepEqual(reply.more, {});
  assert.deepEqual(reply.gone.comments, entries.toSorted((a, b) => a.group - b.group).map((e) => e.key));
});

test("REST continuation returns missing rows and resets after server replacement", async () => {
  const request = _envelope("crosswalks__layouts");
  const spec = request.groups.crosswalks__layouts;
  request.groups.crosswalks__layouts = { ...spec, digests: { 0: "0".repeat(64) } };
  const first = await _pull("viewer", request);
  assert.equal(first.complete, false);
  assert.deepEqual(first.more.crosswalks__layouts, [0]);
  const next = await _pull("viewer", _envelope("crosswalks__layouts", { missing: "1" }));
  assert.deepEqual(next.gone.crosswalks__layouts, ["missing"]);
  assert.equal(next.complete, true);
  const keys = Object.fromEntries(next.changes.crosswalks__layouts.map((e) => [e.key, e.version]));
  const unchanged = await _pull("viewer", _envelope("crosswalks__layouts", keys));
  assert.deepEqual(unchanged.changes.crosswalks__layouts, []);
  const restored = await _pull("viewer", _envelope("crosswalks__layouts", keys, { serverId: randomUUID() }));
  assert.deepEqual(restored, { ...examples.pullIdentityResponse, serverId });
});

async function _asCaller(role, run) {
  return db.begin(async (sql) => {
    await sql`set local role authenticated`;
    await sql`select set_config('request.jwt.claims',
      ${JSON.stringify({ sub: ids.get(_userId(roles[role])), role: "authenticated" })}, true)`;
    return run(sql);
  });
}

async function _ordinarySnapshot(role) {
  const rows = await _asCaller(role, (sql) => sql`
    select id::text as key, xmin::text as version, jsonb_build_object('id',id,'name',name) as row
    from public.individuals where workspace_id = ${workspaceId}`);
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
      individuals: { columns: ["id", "name"], scope: { column: "workspace_id" }, digests },
    },
  });
}

async function _reconcile(reader) {
  const staged = new Map(reader.rows);
  let more = [];
  for (let round = 1; round <= 10; round++) {
    const payload = _comparison(staged, more, round > 3);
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
    assert.ok(more.length > 0, "an incomplete reply specifies unfinished groups");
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
    peakBytes: 0,
  }));
  const initial = await _ordinarySnapshot("owner");
  assert.equal(initial.size, 1203);
  for (const reader of readers) {
    await _reconcile(reader);
    assert.equal(reader.maxRequests, 2, "the cold pull requires continuation");
    assert.ok(isDeepStrictEqual(reader.rows, initial), "cold rows match the original snapshot");
  }

  // Each write touches the next distinct row. The largest observed number
  // identifies the exact committed prefix that could be seen in one snapshot.
  const writes = [];
  let writing = true;
  const writer = async () => {
    try {
      for (let n = 1; n <= 729; n++) {
        const [entry] = await _asCaller("owner", (sql) => sql`
          update public.individuals set name = ${String(n)}
          where concept_id = ${concept} and external_id = ${String(n)}
          returning id::text as key, xmin::text as version,
            jsonb_build_object('id',id,'name',name) as row`);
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
  const runs = await Promise.allSettled([writer(), ...readers.map(readWhileBusy)]);
  for (const run of runs) {
    if (run.status === "rejected") {
      throw run.reason;
    }
  }
  assert.equal(new Set(writes.map(({ version }) => version)).size, 729, "distinct commits");
  for (const reader of readers) {
    let intermediate = 0;
    for (const snapshot of reader.snapshots) {
      const end = Math.max(...Array.from(snapshot.values(), (entry) => Number(entry.row.name)));
      if (end > 0 && end < writes.length) {
        intermediate++;
      }
      const expected = new Map(initial);
      writes.slice(0, end).forEach((entry) => expected.set(entry.key, entry));
      assert.ok(isDeepStrictEqual(snapshot, expected), "every completion equals one committed snapshot");
    }
    assert.ok(intermediate > 0, "reader completed while commits were arriving");
    assert.ok(reader.maxRequests >= 4, "a busy comparison reached the all-keys request");
    await _reconcile(reader);
    const quiet = await _ordinarySnapshot(reader.role);
    assert.ok(isDeepStrictEqual(reader.rows, quiet), "quiet reconciliation matches one ordinary SELECT");
    t.diagnostic(
      `${reader.role} completed ${intermediate} live comparisons, max ${reader.maxRequests} requests, peak ${reader.peakBytes} reply bytes`,
    );
  }
});
