import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionExpiredError } from "$/ServerApiClient";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Workspace } from "$/models/Workspace/Workspace";

const { reportErrorMock } = vi.hoisted(() => {
  return { reportErrorMock: vi.fn() };
});
vi.mock("@/lib/offline/AppUpdateWait/AppUpdateWait", () => {
  return {
    AppUpdateWait: { reportError: reportErrorMock },
  };
});

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;

vi.mock("@avandar/browser-utils", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@avandar/browser-utils")>()),
    getIsOnline: () => {
      return true;
    },
  };
});

/**
 * Reads the shipped retry predicate off the client rather than re-declaring
 * it, so a change to the real configuration is what these tests see.
 */
function _getRetryPredicate(): (
  failureCount: number,
  error: unknown,
) => boolean {
  const { retry } = AvaQueryClient.getDefaultOptions().queries ?? {};
  if (typeof retry !== "function") {
    throw new Error("Expected AvaQueryClient to configure a retry function");
  }
  return retry as (failureCount: number, error: unknown) => boolean;
}

describe("AvaQueryClient retry policy", () => {
  it("retries an ordinary failure once while online", () => {
    // The positive control. Without it, the assertions below would pass just
    // as well against a predicate that refused to retry anything at all.
    const retry = _getRetryPredicate();
    expect(retry(0, new Error("network blip"))).toBe(true);
    expect(retry(1, new Error("network blip"))).toBe(false);
  });

  it("does not retry a workspace authorization refusal", () => {
    // A denial is a decision, not a fault: the retry would repeat the same
    // membership read, reach the same answer, and only delay the error.
    const retry = _getRetryPredicate();
    const denial = new WorkspaceMembershipDeniedError({
      code: "not-a-member",
      workspaceId: WORKSPACE_ID,
    });
    expect(retry(0, denial)).toBe(false);
  });

  it.each(["not-authenticated", "principal-mismatch", "not-a-member"] as const)(
    "does not retry a denial with code %s",
    (code) => {
      const retry = _getRetryPredicate();
      expect(
        retry(
          0,
          new WorkspaceMembershipDeniedError({
            code,
            workspaceId: WORKSPACE_ID,
          }),
        ),
      ).toBe(false);
    },
  );

  it("does not retry a concept the caller may not query", () => {
    // Like the workspace refusals, this is a decision: the same query would
    // name the same concept and be refused again.
    const retry = _getRetryPredicate();
    const denial = new ConceptRelationDeniedError({
      conceptId: "22222222-2222-4222-8222-222222222222" as Concept.Id,
    });
    expect(retry(0, denial)).toBe(false);
  });

  it("still does not retry an expired session", () => {
    // Pins the pre-existing branch, so adding the denial case above cannot
    // quietly displace it.
    const retry = _getRetryPredicate();
    expect(retry(0, new SessionExpiredError("/datasets"))).toBe(false);
  });
});

describe("AvaQueryClient error reporting", () => {
  afterEach(() => {
    reportErrorMock.mockReset();
    AvaQueryClient.clear();
  });
  it("reports a failed read while retaining saved data", async () => {
    const error = new TypeError("Failed to fetch");
    AvaQueryClient.setQueryData(["pages"], ["saved"]);
    await expect(
      AvaQueryClient.fetchQuery({
        queryKey: ["pages"],
        queryFn: () => {
          return Promise.reject(error);
        },
        retry: false,
        staleTime: 0,
      }),
    ).rejects.toBe(error);
    expect(AvaQueryClient.getQueryData(["pages"])).toEqual(["saved"]);
    expect(reportErrorMock).toHaveBeenCalledWith(error, expect.anything());
  });
  it("reports a failed save", async () => {
    const error = new TypeError("Failed to fetch");
    await expect(
      AvaQueryClient.getMutationCache()
        .build(AvaQueryClient, {
          mutationFn: () => {
            return Promise.reject(error);
          },
        })
        .execute(undefined),
    ).rejects.toBe(error);
    expect(reportErrorMock.mock.calls[0]?.[0]).toBe(error);
  });
});
