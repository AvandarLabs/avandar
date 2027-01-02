import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { SubscriptionParsers } from "$/models/Subscription/SubscriptionParsers";
import { SessionExpiredError } from "$/ServerApiClient";
import { LocationAuthDeniedError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Workspace } from "$/models/Workspace/Workspace";

const { reportErrorMock, checkForUpdateMock } = vi.hoisted(() => {
  return {
    reportErrorMock: vi.fn(),
    checkForUpdateMock: vi.fn().mockResolvedValue(undefined),
  };
});
vi.mock("@/lib/offline/AppUpdateWait/AppUpdateWait", () => {
  return {
    AppUpdateWait: {
      reportError: reportErrorMock,
      checkForUpdate: checkForUpdateMock,
    },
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

  it.each([401, 403] as const)(
    "does not retry a location read the server refused with %s",
    (status) => {
      const retry = _getRetryPredicate();
      const refusal = new LocationAuthDeniedError({
        message: "Failed to read location settings",
        status,
      });
      expect(retry(0, refusal)).toBe(false);
    },
  );

  it.each([
    ["a 401 status", { status: 401 }],
    ["a 403 status", { status: 403 }],
    ["the code of an expired token", { code: "PGRST301" }],
    ["the code of a missing privilege", { code: "42501" }],
  ] as const)("does not retry a read refused with %s", (_label, refusal) => {
    const retry = _getRetryPredicate();
    const error = Object.assign(new Error("refused"), refusal);
    expect(retry(0, error)).toBe(false);
  });

  it("retries a read the server failed to answer", () => {
    const retry = _getRetryPredicate();
    const error = Object.assign(new Error("server error"), { status: 500 });
    expect(retry(0, error)).toBe(true);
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
    checkForUpdateMock.mockClear();
    AvaQueryClient.clear();
  });
  it("preserves the original rejection and skips probing when error inspection throws", async () => {
    const throwingGetterError = Object.defineProperty(
      new Error("original failure"),
      "code",
      {
        get(): never {
          throw new Error("getter failed");
        },
        enumerable: true,
      },
    );
    const throwingProxy = new Proxy(
      {},
      {
        has: () => {
          throw new Error("trap failed");
        },
      },
    );
    const saved = ["saved"];
    AvaQueryClient.setQueryData(["guarded"], saved);

    await expect(
      AvaQueryClient.fetchQuery({
        queryKey: ["guarded"],
        queryFn: () => {
          return Promise.reject(throwingGetterError);
        },
        retry: false,
        staleTime: 0,
      }),
    ).rejects.toBe(throwingGetterError);

    await expect(
      AvaQueryClient.fetchQuery({
        queryKey: ["guarded-proxy"],
        queryFn: () => {
          return Promise.reject(throwingProxy);
        },
        retry: false,
      }),
    ).rejects.toBe(throwingProxy);

    await expect(
      AvaQueryClient.getMutationCache()
        .build(AvaQueryClient, {
          mutationFn: () => {
            return Promise.reject(throwingGetterError);
          },
        })
        .execute(undefined),
    ).rejects.toBe(throwingGetterError);

    expect(AvaQueryClient.getQueryData(["guarded"])).toEqual(saved);
    expect(checkForUpdateMock).not.toHaveBeenCalled();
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
    expect(reportErrorMock).toHaveBeenCalledWith(error);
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
  it.each([
    new z.ZodError([]),
    { code: "PGRST204" },
    { code: "42703" },
    { code: "22P02" },
  ])("probes after schema mismatch %s", async (error) => {
    AvaQueryClient.setQueryData(["workspace"], ["saved"]);
    await expect(
      AvaQueryClient.fetchQuery({
        queryKey: ["workspace"],
        queryFn: () => {
          return Promise.reject(error);
        },
        staleTime: 0,
        retry: false,
      }),
    ).rejects.toBe(error);
    expect(AvaQueryClient.getQueryData(["workspace"])).toEqual(["saved"]);
    expect(reportErrorMock).toHaveBeenCalledWith(error);
    expect(checkForUpdateMock).toHaveBeenCalledTimes(1);
  });
  it.each([
    new TypeError("offline"),
    { code: "42501" },
    { code: "PGRST205", message: "other table" },
  ])("does not probe unrelated error %s", async (error) => {
    await expect(
      AvaQueryClient.fetchQuery({
        queryKey: ["failure"],
        queryFn: () => {
          return Promise.reject(error);
        },
        retry: false,
      }),
    ).rejects.toBe(error);
    expect(checkForUpdateMock).not.toHaveBeenCalled();
  });

  it("probes when a retained workspace refetch fails subscription parsing", async () => {
    const row: Parameters<typeof SubscriptionParsers.fromDBReadToModelRead>[0] =
      {
        id: "11111111-1111-4111-8111-111111111111",
        workspace_id: "11111111-1111-4111-8111-111111111111",
        subscription_owner_id: "11111111-1111-4111-8111-111111111111",
        polar_subscription_id: null,
        polar_customer_id: null,
        polar_customer_email: null,
        polar_product_id: null,
        feature_plan_type: "free",
        subscription_status: "active",
        started_at: null,
        ends_at: null,
        ended_at: null,
        created_at: "2025-01-01T00:00:00Z",
        updated_at: "2025-01-01T00:00:00Z",
        current_period_start: null,
        current_period_end: null,
        max_seats_allowed: 1,
        max_datasets_allowed: null,
        max_dashboards_allowed: null,
      } as never;
    const key = ["Workspace", "getWorkspacesOfCurrentUser"];
    const saved = [{ id: "ws-1" }];
    AvaQueryClient.setQueryData(key, saved);
    await expect(
      AvaQueryClient.fetchQuery({
        queryKey: key,
        retry: false,
        staleTime: 0,
        queryFn: async () => {
          return SubscriptionParsers.fromDBReadToModelRead(row);
        },
      }),
    ).rejects.toBeInstanceOf(z.ZodError);
    expect(AvaQueryClient.getQueryData(key)).toEqual(saved);
    expect(reportErrorMock).toHaveBeenCalledWith(expect.any(z.ZodError));
    const parseError = reportErrorMock.mock.calls[0]?.[0] as z.ZodError;
    expect(
      parseError.issues.map((issue) => {
        return issue.path;
      }),
    ).toEqual([["max_shareable_dashboards_allowed"]]);
    expect(checkForUpdateMock).toHaveBeenCalledTimes(1);
  });
  it("reports the missing main table without a redundant probe", async () => {
    vi.stubEnv("DEV", false);
    const error = {
      code: "PGRST205",
      message:
        "Could not find the table 'public.dashboards' in the schema cache",
    };
    try {
      await expect(
        AvaQueryClient.fetchQuery({
          queryKey: ["missing"],
          queryFn: () => {
            return Promise.reject(error);
          },
          retry: false,
        }),
      ).rejects.toBe(error);
      expect(reportErrorMock).toHaveBeenCalledWith(error);
      expect(checkForUpdateMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("probes concurrent background parse failures without losing cached data", async () => {
    const key = ["Workspace", "getWorkspacesOfCurrentUser"];
    const saved = [{ id: "ws-1" }];
    AvaQueryClient.setQueryData(key, saved);
    const failure = () => {
      return Promise.reject(new z.ZodError([]));
    };
    await Promise.allSettled([
      AvaQueryClient.fetchQuery({
        queryKey: ["mismatch", 1],
        queryFn: failure,
        retry: false,
      }),
      AvaQueryClient.fetchQuery({
        queryKey: ["mismatch", 2],
        queryFn: failure,
        retry: false,
      }),
    ]);
    expect(checkForUpdateMock).toHaveBeenCalledTimes(2);
    expect(AvaQueryClient.getQueryData(key)).toEqual(saved);
  });
});
