/** Tests cleanup when seeding a case record fails. */
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { seedCaseRecord } from "./seedCaseRecord";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Database } from "$/types/database.types";

const CASE_RECORD_OPTIONS = {
  workspaceId: "22222222-2222-4222-8222-222222222222",
  ownerEmail: "owner@example.com",
  caseTypeName: "Cleanup Case Type",
  recordName: "Cleanup Case",
};

describe("seedCaseRecord", () => {
  it("deletes the created concept when inserting the individual fails", async () => {
    const fake = _makeFakeAdmin();

    await expect(
      seedCaseRecord({ admin: fake.admin, ...CASE_RECORD_OPTIONS }),
    ).rejects.toThrow("individual insert failed");

    expect(fake.getCreatedConceptId()).toBeDefined();
    expect(fake.deletedConceptIds).toEqual([fake.getCreatedConceptId()]);
  });

  it("rethrows the original insert failure even if concept cleanup fails", async () => {
    const fake = _makeFakeAdmin({ failCleanup: true });

    await expect(
      seedCaseRecord({ admin: fake.admin, ...CASE_RECORD_OPTIONS }),
    ).rejects.toThrow("individual insert failed");

    expect(fake.getCreatedConceptId()).toBeDefined();
    expect(fake.deletedConceptIds).toEqual([fake.getCreatedConceptId()]);
  });
});

function _getConceptId(payload: unknown): string {
  if (typeof payload === "object" && payload && "p_concept" in payload) {
    const concept = payload.p_concept;
    if (
      typeof concept === "object" &&
      concept &&
      "id" in concept &&
      typeof concept.id === "string"
    ) {
      return concept.id;
    }
  }
  throw new Error("Missing concept ID in seed request");
}

function _makeFakeAdminFetch(options: {
  failCleanup: boolean;
  deletedConceptIds: string[];
  onConceptCreated: (conceptId: string) => void;
}): typeof globalThis.fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const { pathname, searchParams } = new URL(request.url);
    const { method } = request;
    if (
      method === "POST" &&
      pathname === "/rest/v1/rpc/util__get_user_id_by_email"
    ) {
      return Response.json("11111111-1111-4111-8111-111111111111");
    }
    if (method === "POST" && pathname === "/rest/v1/rpc/rpc_concepts__create") {
      options.onConceptCreated(_getConceptId(await request.json()));
      return Response.json({});
    }
    if (method === "POST" && pathname === "/rest/v1/individuals") {
      return Response.json(
        { message: "individual insert failed" },
        { status: 500 },
      );
    }
    if (method === "DELETE" && pathname === "/rest/v1/concepts") {
      const idFilter = searchParams.get("id") ?? "";
      options.deletedConceptIds.push(idFilter.replace(/^eq\./, ""));
      return options.failCleanup
        ? Response.json({ message: "cleanup failed" }, { status: 500 })
        : new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${method} ${request.url}`);
  };
}

function _makeFakeAdmin(options: { failCleanup?: boolean } = {}): {
  admin: AvaSupabaseDBClient;
  getCreatedConceptId: () => string | undefined;
  deletedConceptIds: string[];
} {
  let createdConceptId: string | undefined;
  const deletedConceptIds: string[] = [];
  const fetch = _makeFakeAdminFetch({
    failCleanup: options.failCleanup === true,
    deletedConceptIds,
    onConceptCreated: (conceptId) => {
      createdConceptId = conceptId;
    },
  });

  return {
    admin: createClient<Database>("http://127.0.0.1:1", "test-key", {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch },
    }),
    getCreatedConceptId: () => {
      return createdConceptId;
    },
    deletedConceptIds,
  };
}
