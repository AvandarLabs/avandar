import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import {
  RestClient,
  crosswalkId,
  digestEntries,
  envelope,
  examples,
  fixtureId,
  keyGroup,
  makeWireRowsFromServerRows,
  roles,
  scopes,
  serverId,
  sorted,
  tokens,
  workspaceId,
} from "./fixture.mjs";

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
        const parents = await RestClient.request(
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
      const normal = await RestClient.request(
        `/rest/v1/${table}?${query}`,
        undefined,
        tokens[role],
      );
      assert.equal(normal.status, 200, `ordinary ${table} read`);
      const reply = await RestClient.pull(role, envelope(table));
      assert.equal(reply.complete, true, `complete ${table} comparison`);
      const rows = reply.changes[table].map((entry) => entry.row);
      assert.ok(
        isDeepStrictEqual(
          sorted(rows),
          sorted(makeWireRowsFromServerRows(table, normal.body)),
        ),
        `${table} matches ordinary SELECT`,
      );
      if (table === "crosswalks__mappings") {
        const rpc = await RestClient.request(
          "/rest/v1/rpc/rpc_crosswalks__list_mappings",
          { p_crosswalk_id: crosswalkId },
          tokens[role],
        );
        assert.equal(rpc.status, 200);
        const mappings = rows.filter((row) => row.crosswalk_id === crosswalkId);
        assert.ok(
          isDeepStrictEqual(
            sorted(mappings),
            sorted(makeWireRowsFromServerRows(table, rpc.body)),
          ),
          "complete mappings RPC matches pull for empty, mixed and hidden layouts",
        );
        if (role === "viewer") {
          const layoutIds = new Set(mappings.map((row) => row.layout_id));
          assert.ok(
            layoutIds.has(fixtureId("c2710004-0000-4000-8000-000000000004")),
            "empty",
          );
          assert.ok(
            layoutIds.has(fixtureId("c2710002-0000-4000-8000-000000000002")),
            "mixed",
          );
          assert.ok(
            !layoutIds.has(fixtureId("c2710003-0000-4000-8000-000000000003")),
            "hidden",
          );
        }
      }
    }
  });
}

test("unsigned REST pull is rejected", async () => {
  const result = await RestClient.request("/rest/v1/rpc/sync_pull", {
    p_request: envelope("crosswalks"),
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
    const reply = await RestClient.pull("stranger", {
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
    [keyGroup(held.key)]: digestEntries([held]),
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
    entries.map(({ key }) => keyGroup(key)),
    entries.map(({ group }) => group),
  );
  assert.equal(digestEntries(entries.toReversed()), digest);
  const digests = Object.fromEntries(
    entries.map(({ group }) => [group, "0".repeat(64)]),
  );
  const keys = Object.fromEntries(
    entries.map(({ key, version }) => [key, version]),
  );
  const request = envelope("comments", keys);
  request.groups.comments = { ...request.groups.comments, digests };
  const reply = await RestClient.pull("viewer", request);
  assert.equal(reply.complete, true);
  assert.deepEqual(reply.more, {});
  assert.deepEqual(
    reply.gone.comments,
    entries.toSorted((a, b) => a.group - b.group).map((e) => e.key),
  );
});

test("REST continuation returns missing rows and resets after server replacement", async () => {
  const request = envelope("crosswalks__layouts");
  const spec = request.groups.crosswalks__layouts;
  request.groups.crosswalks__layouts = {
    ...spec,
    digests: { 0: "0".repeat(64) },
  };
  const first = await RestClient.pull("viewer", request);
  assert.equal(first.complete, false);
  assert.deepEqual(first.more.crosswalks__layouts, [0]);
  const next = await RestClient.pull(
    "viewer",
    envelope("crosswalks__layouts", { missing: "1" }),
  );
  assert.deepEqual(next.gone.crosswalks__layouts, ["missing"]);
  assert.equal(next.complete, true);
  const keys = Object.fromEntries(
    next.changes.crosswalks__layouts.map((e) => [e.key, e.version]),
  );
  const unchanged = await RestClient.pull(
    "viewer",
    envelope("crosswalks__layouts", keys),
  );
  assert.deepEqual(unchanged.changes.crosswalks__layouts, []);
  const restored = await RestClient.pull(
    "viewer",
    envelope("crosswalks__layouts", keys, { serverId: randomUUID() }),
  );
  assert.deepEqual(restored, { ...examples.pullIdentityResponse, serverId });
});

test("REST pull answers 100,000 listed keys and refuses more than 16 MiB", async (t) => {
  const listed = (count, version) =>
    envelope(
      "individuals",
      Object.fromEntries(
        Array.from({ length: count }, (_, index) => [
          `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
          version,
        ]),
      ),
    );
  const started = performance.now();
  const reply = await RestClient.pull("owner", listed(100_000, "4294967295"));
  t.diagnostic(`100,000 keys in ${Math.round(performance.now() - started)} ms`);
  assert.equal(reply.complete, true);
  assert.equal(reply.gone.individuals.length, 100_000);
  assert.deepEqual(
    await RestClient.pull("owner", listed(1, "x".repeat(16_777_216))),
    {
      status: "error",
      reason: "request_too_large",
    },
  );
});
