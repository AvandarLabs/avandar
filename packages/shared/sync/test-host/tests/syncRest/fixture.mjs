import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before } from "node:test";
import postgres from "postgres";

/** Connection settings from the active local Supabase stack. */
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
/** Shares a local connection for fixture setup and ordinary reads. */
const db = postgres(settings.DB_URL, { max: 1 });
/** Maps test role names to the identity slots in the SQL fixture. */
const roles = {
  owner: 1,
  viewer: 2,
  editor: 3,
  stranger: 4,
  admin: 6,
  singleShare: 7,
  noWorkspace: 8,
};
/** Holds the signed-in REST token for each test role. */
const tokens = {};
/** Maps template UUIDs to the IDs allocated for this run. */
const ids = new Map();
/** Holds each test table's selectable columns and pull scope. */
const scopes = new Map();
const decimalFields = new Map();
const fixture = readFileSync(
  "supabase/tests/database/sync/pull.test.sql",
  "utf8",
);
/** Contains the request and reply examples shared with Rust tests. */
const { examples } = JSON.parse(
  readFileSync(new URL("../../../fixtures/wire.json", import.meta.url), "utf8"),
);
/** Identifies the main workspace used by the suite. */
const workspaceId = fixtureId("c2100001-0000-4000-8000-000000000001");
const secondWorkspace = fixtureId("c2100002-0000-4000-8000-000000000002");
/** Identifies the seeded crosswalk with mixed layout visibility. */
const crosswalkId = fixtureId("c2700001-0000-4000-8000-000000000001");
const identities = [];
/** Holds the server identity returned by the initial pull. */
let serverId;

/** Returns a stable UUID for a template ID during this run. */
function fixtureId(original) {
  if (!ids.has(original)) {
    ids.set(original, randomUUID());
  }
  return ids.get(original);
}

/** Returns the SQL fixture UUID for an identity slot. */
function userId(number) {
  return `c200000${number}-0000-4000-8000-00000000000${number}`;
}

function _fixtureBlock(name) {
  const [, section] = fixture.split(`-- Begin shared REST ${name}.`);
  const [sql, tail] = section.split(`-- End shared REST ${name}.`);
  assert.ok(tail, "shared SQL fixture must be delimited");
  return sql;
}

/** Calls the local Supabase REST endpoints for the test roles. */
const RestClient = {
  /** Returns the response status, parsed JSON and wire byte count. */
  async request(path, body, token) {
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
  },

  /** Returns a successful pull for a role and updates any size metrics. */
  async pull(role, request, metrics) {
    const reply = await RestClient.request(
      "/rest/v1/rpc/sync_pull",
      { p_request: request },
      tokens[role],
    );
    assert.equal(reply.status, 200, "signed-in pull succeeds");
    if (metrics) {
      metrics.peakBytes = Math.max(metrics.peakBytes, reply.bytes);
    }
    return reply.body;
  },

  /** Sends one apply request and returns the raw REST result. */
  async apply(role, operation) {
    return RestClient.request(
      "/rest/v1/rpc/sync_apply",
      { p_request: operation },
      tokens[role],
    );
  },

  /** Send the same bytes again only after 40001, five attempts at most. */
  async applyUntilSettled(role, operation) {
    for (let attempts = 1; attempts <= 5; attempts++) {
      const reply = await RestClient.apply(role, operation);
      if (reply.body.code !== "40001") {
        assert.equal(
          reply.status,
          200,
          `settled apply, got ${reply.body.code}`,
        );
        return { attempts, body: reply.body };
      }
    }
    assert.fail("the operation met another save in all five attempts");
  },
};

/** Builds a single-table pull request for the current fixture. */
function envelope(table, keys = {}, extra = {}) {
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

/** Returns the pull group byte for a record key. */
function keyGroup(key) {
  return createHash("sha256").update(key, "utf8").digest()[0];
}

/** Returns the wire digest for the given record keys and versions. */
function digestEntries(entries) {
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
    const created = await RestClient.request(
      "/auth/v1/admin/users",
      { email, password, email_confirm: true },
      settings.SERVICE_ROLE_KEY,
    );
    assert.ok([200, 201].includes(created.status), "local identity setup");
    identities.push(created.body.id);
    ids.set(userId(number), created.body.id);
    passwords[role] = { email, password };
  }
  identities.push(fixtureId(userId(5)));
  // The pgTAP scenario is rolled back. Give this committed copy unique IDs,
  // slugs and emails, and delete only the identities this run allocated.
  const suffix = randomUUID().slice(0, 8);
  const setup = _fixtureBlock("fixtures")
    .replaceAll(/c2[0-9]{6}-0000-4000-8000-[0-9]{12}/g, fixtureId)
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
    const session = await RestClient.request(
      "/auth/v1/token?grant_type=password",
      passwords[role],
    );
    assert.equal(session.status, 200, "local password sign-in");
    tokens[role] = session.body.access_token;
  }
  const hello = await RestClient.pull(
    "owner",
    envelope("comments", {}, { serverId: null }),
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

/** Converts numeric database fields to the decimal strings used on the wire. */
function makeWireRowsFromServerRows(table, rows) {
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

/** Sorts rows for comparisons that ignore row order. */
function sorted(rows) {
  return rows.toSorted((a, b) =>
    JSON.stringify(a, Object.keys(a).sort()).localeCompare(
      JSON.stringify(b, Object.keys(b).sort()),
    ),
  );
}

/** Selects the isolation level sync apply requires. */
const REPEATABLE_READ = "isolation level repeatable read";

/** Runs the callback in a transaction with the chosen caller's claims. */
async function asCaller(role, run, { connection = db, isolation = "" } = {}) {
  return connection.begin(isolation, async (sql) => {
    await sql`set local role authenticated`;
    await sql`select set_config('request.jwt.claims',
      ${JSON.stringify({ sub: ids.get(userId(roles[role])), role: "authenticated" })}, true)`;
    return run(sql);
  });
}

export {
  REPEATABLE_READ,
  asCaller,
  crosswalkId,
  db,
  digestEntries,
  envelope,
  examples,
  fixtureId,
  ids,
  keyGroup,
  makeWireRowsFromServerRows,
  RestClient,
  roles,
  scopes,
  serverId,
  settings,
  sorted,
  tokens,
  userId,
  workspaceId,
};
