/** What a window still sends once it closes, or once access ends. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient("https://api.example.test", "test-anon-key", {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  return {
    AvaSupabase: {
      db: () => {
        return client;
      },
    },
  };
});

import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  configureJobTestTransport,
  WEB_SESSION,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { isJobTicketCurrent } from "@/lib/jobs/isJobTicketCurrent";
import {
  TEST_CHAINS,
  TEST_JOB_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  LOCATED_ID,
  OWNER_ID,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import {
  makeWindowSettings,
  openTestWindow,
  OTHER_USER_ID,
  resetTestWindow,
  WINDOW_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import { createFindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { TestWindow } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";

type SessionReply = Awaited<
  ReturnType<ReturnType<typeof AvaSupabase.db>["auth"]["getSession"]>
>;

const START = {
  datasetId: LOCATED_ID,
  chains: TEST_CHAINS,
  expectedBinding: createExpectedGeocodeBinding(makeWindowSettings()),
};

/** What ends an agreement while the person's session goes on. */
const ENDINGS = [
  {
    label: "the window closes",
    end: ({ closeWindow }: TestWindow) => {
      closeWindow();
    },
  },
  {
    label: "access to the dataset is lost",
    end: () => {
      LocationReadScope.revoke(LOCATED_ID);
    },
  },
  {
    label: "access to the workspace is lost",
    end: () => {
      LocationReadScope.revokeWorkspace(WORKSPACE_ID);
    },
  },
];

const fetchImpl = vi.fn<typeof fetch>();

/** The saved row the server answers a save with. */
function _makeSavedRow(): DatasetGeocodingBinding.T<"DBRead"> {
  const saved = makeWindowSettings();
  return {
    address_column_ids: [...saved.addressColumnIds],
    consented_at: saved.consentedAt,
    consented_by: saved.consentedBy,
    country_code: saved.countryCode,
    created_at: saved.createdAt,
    dataset_id: saved.datasetId,
    id: saved.id,
    language: saved.language,
    latitude_column_id: saved.latitudeColumnId,
    longitude_column_id: saved.longitudeColumnId,
    match_column_id: saved.matchColumnId,
    updated_at: saved.updatedAt,
    workspace_id: saved.workspaceId,
  };
}

/**
 * Makes `call` in an open window and holds the session it waits for, until
 * `releaseSession` answers with a valid one or with `reply`.
 */
async function _callWithHeldSession<Result>(
  call: (services: TestWindow["services"]) => Promise<Result>,
) {
  const session = Promise.withResolvers<SessionReply>();
  const testWindow = await openTestWindow({ fetchImpl });
  const { auth } = AvaSupabase.db();
  const getSession = vi
    .spyOn(auth, "getSession")
    .mockReturnValue(session.promise);
  configureJobTestTransport({
    fetchImpl,
    getWebSession: () => {
      return auth.getSession();
    },
  });
  const pending = call(testWindow.services);
  // Losing access can reject the call before the test looks at it.
  pending.catch(() => {});
  await vi.waitFor(() => {
    expect(getSession).toHaveBeenCalledTimes(1);
  });
  return {
    pending,
    testWindow,
    releaseSession: async (
      reply: SessionReply = { data: { session: WEB_SESSION }, error: null },
    ) => {
      session.resolve(reply);
      // A timer runs after every promise step a late send would need.
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    },
  };
}

beforeEach(() => {
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-anon-key");
  fetchImpl.mockReset();
  vi.stubGlobal("fetch", fetchImpl);
});

afterEach(() => {
  resetTestWindow();
  vi.unstubAllEnvs();
});

describe("startRun", () => {
  beforeEach(() => {
    fetchImpl.mockImplementation(async () => {
      return Response.json(TEST_JOB_ID);
    });
  });

  it.each(ENDINGS)(
    "sends nothing when $label while the session is still being read",
    async ({ end }) => {
      const { pending, releaseSession, testWindow } =
        await _callWithHeldSession((services) => {
          return services.startRun(START);
        });

      end(testWindow);
      await releaseSession();

      await expect(pending).rejects.toThrow();
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it.each(ENDINGS)(
    "returns the run of a start already sent when $label",
    async ({ end }) => {
      const reply = Promise.withResolvers<Response>();
      fetchImpl.mockReturnValue(reply.promise);
      const testWindow = await openTestWindow({ fetchImpl });
      const start = testWindow.services.startRun(START);
      await vi.waitFor(() => {
        expect(fetchImpl).toHaveBeenCalledTimes(1);
      });

      end(testWindow);
      expect(fetchImpl.mock.calls[0]![1]?.signal?.aborted).toBe(false);
      reply.resolve(Response.json(TEST_JOB_ID));

      expect(await start).toBe(TEST_JOB_ID);
    },
  );
});

describe("saveSettings", () => {
  const save = (services: TestWindow["services"]) => {
    return services.saveSettings(WINDOW_DRAFT);
  };

  beforeEach(() => {
    fetchImpl.mockImplementation(async () => {
      return Response.json(_makeSavedRow());
    });
  });

  it("sends the agreed settings once, signed with the session it waited for", async () => {
    const { pending, releaseSession } = await _callWithHeldSession(save);
    expect(fetchImpl).not.toHaveBeenCalled();

    await releaseSession();

    expect(await pending).toStrictEqual(makeWindowSettings());
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, request] = fetchImpl.mock.calls[0]!;
    const headers = new Headers(request?.headers);
    expect(String(url)).toBe(
      "https://api.example.test/rest/v1/rpc/rpc_datasets__save_geocoding_binding",
    );
    expect(headers.get("Authorization")).toBe(
      `Bearer ${WEB_SESSION.access_token}`,
    );
    expect(headers.get("apikey")).toBe("test-anon-key");
    expect(JSON.parse(String(request?.body))).toStrictEqual({
      p_dataset_id: WINDOW_DRAFT.datasetId,
      p_address_column_ids: WINDOW_DRAFT.addressColumnIds,
      p_country_code: WINDOW_DRAFT.countryCode,
      p_language: WINDOW_DRAFT.language,
    });
  });

  it.each(ENDINGS)(
    "sends nothing when $label while the session is still being read",
    async ({ end }) => {
      const { pending, releaseSession, testWindow } =
        await _callWithHeldSession(save);

      end(testWindow);
      await releaseSession();

      await expect(pending).rejects.toThrow();
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it("sends nothing when the read finds no session", async () => {
    const { pending, releaseSession } = await _callWithHeldSession(save);

    await releaseSession({ data: { session: null }, error: null });

    await expect(pending).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends nothing when the read finds someone else's session", async () => {
    const { pending, releaseSession } = await _callWithHeldSession(save);
    const otherSession = {
      ...WEB_SESSION,
      user: { ...WEB_SESSION.user, id: OTHER_USER_ID },
    };

    await releaseSession({ data: { session: otherSession }, error: null });

    await expect(pending).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("passes on the server's refusal with its hint", async () => {
    fetchImpl.mockImplementation(async () => {
      return Response.json(
        { message: "Refused", hint: "column_not_in_dataset" },
        { status: 400 },
      );
    });
    const { pending, releaseSession } = await _callWithHeldSession(save);

    await releaseSession();

    await expect(pending).rejects.toMatchObject({
      hint: "column_not_in_dataset",
    });
  });
});

describe("access that ends while the session's ticket stays current", () => {
  it.each([
    {
      label: "the server refused the dataset",
      end: () => {
        LocationReadScope.revoke(LOCATED_ID);
      },
    },
    {
      label: "the same person signed in again",
      end: () => {
        LocationReadScope.onAuthChange("SIGNED_IN", OWNER_ID);
        JobSession.observe("SIGNED_IN", OWNER_ID);
      },
    },
  ])(
    "changes the access token when $label, and only new services send",
    async ({ end }) => {
      fetchImpl.mockImplementation(async () => {
        return Response.json(TEST_JOB_ID);
      });
      const getToken = () => {
        return LocationReadScopeGuard.getToken({
          workspaceId: WORKSPACE_ID,
          datasetId: LOCATED_ID,
        });
      };
      const { queryClient, services, ticket } = await openTestWindow({
        fetchImpl,
      });
      const openingToken = getToken();

      end();

      expect(isJobTicketCurrent(ticket)).toBe(true);
      expect(getToken()).not.toBe(openingToken);
      await expect(services.startRun(START)).rejects.toThrow();
      expect(fetchImpl).not.toHaveBeenCalled();
      const newServices = createFindLocationsServices({
        datasetId: LOCATED_ID,
        workspaceId: WORKSPACE_ID,
        ticket,
        signal: new AbortController().signal,
        queryClient,
      });
      expect(await newServices.startRun(START)).toBe(TEST_JOB_ID);
    },
  );
});

describe("isOwnerCurrent", () => {
  it.each([
    {
      label: "the window closed",
      change: ({ closeWindow }: TestWindow) => {
        closeWindow();
      },
    },
    {
      label: "the connection to the server is suspended",
      change: ({ ticket }: TestWindow) => {
        JobSession.suspend(ticket);
      },
    },
  ])("is true after $label", async ({ change }) => {
    const testWindow = await openTestWindow();

    change(testWindow);

    expect(testWindow.services.isOwnerCurrent()).toBe(true);
  });

  it.each([
    {
      label: "another person signed in",
      change: () => {
        JobSession.observe("SIGNED_IN", OTHER_USER_ID);
      },
    },
    {
      label: "the person signed out",
      change: () => {
        JobSession.observe("SIGNED_OUT", undefined);
      },
    },
    {
      label: "a new sign-in began",
      change: () => {
        JobSession.beginTransition();
      },
    },
  ])("is false after $label", async ({ change }) => {
    const { services } = await openTestWindow();

    change();

    expect(services.isOwnerCurrent()).toBe(false);
  });
});
