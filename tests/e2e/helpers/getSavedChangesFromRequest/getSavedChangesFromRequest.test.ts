import { describe, expect, it } from "vitest";
import { getSavedChangesFromRequest } from "./getSavedChangesFromRequest";

const API_URL = "http://127.0.0.1:54321/rest/v1";

function _makeRequest({
  path,
  body,
}: Readonly<{ path: string; body?: unknown }>): {
  url: () => string;
  postData: () => string | null;
} {
  return {
    url: () => {
      return `${API_URL}${path}`;
    },
    postData: () => {
      return body === undefined ? null : JSON.stringify(body);
    },
  };
}

describe("getSavedChangesFromRequest", () => {
  it("returns every change of a save", () => {
    const changes = [
      { table: "maps", key: "1", kind: "insert", data: { name: "Clinics" } },
      { table: "datasets", key: "2", kind: "delete", from: { id: "2" } },
    ];

    expect(
      getSavedChangesFromRequest(
        _makeRequest({
          path: "/rpc/sync_apply",
          body: { p_request: { contract: 1, changes } },
        }),
      ),
    ).toEqual(changes);
  });

  it.each([
    { what: "a save without a body", path: "/rpc/sync_apply" },
    { what: "a read", path: "/maps?select=*" },
    {
      what: "another procedure",
      path: "/rpc/rpc_resources__make_private",
      body: { p_request: { changes: [{ table: "maps", kind: "update" }] } },
    },
  ])("returns no change for $what", ({ path, body }) => {
    expect(getSavedChangesFromRequest(_makeRequest({ path, body }))).toEqual(
      [],
    );
  });
});
