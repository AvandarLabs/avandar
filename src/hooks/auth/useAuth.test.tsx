// @vitest-environment happy-dom
import { prop } from "@avandar/utils";
import "fake-indexeddb/auto";
import {
  dehydrate,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { clear, set } from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignedInPerson } from "@/clients/localRecords/SignedInPerson";
import { ConsentAuditEntryClient } from "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient";
import { UserClient } from "@/clients/UserClient";
import { AvandarQueryClientProvider } from "@/components/providers/AvandarQueryClientProvider/AvandarQueryClientProvider";
import { makeCacheBuster } from "@/components/providers/AvandarQueryClientProvider/queryPersister/queryPersister";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { AuthRestoreProbe } from "@/hooks/auth/__tests__/AuthRestoreProbe";
import { useAuth } from "@/hooks/auth/useAuth";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { AnyRouter } from "@tanstack/react-router";

type AuthListener = (
  event: AuthChangeEvent,
  session: Session | undefined,
) => void;

const { authListeners, isManuallySignedOutMock, unsubscribeMock } = vi.hoisted(
  () => {
    return {
      authListeners: new Set<AuthListener>(),
      isManuallySignedOutMock: vi.fn(),
      unsubscribeMock: vi.fn(),
    };
  },
);

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      // Never answers, so only the events of a test sign people in and out.
      getCurrentSession: () => {
        return new Promise(() => {});
      },
      isManuallySignedOut: isManuallySignedOutMock,
      onAuthStateChange: (listener: AuthListener) => {
        authListeners.add(listener);
        return {
          unsubscribe: () => {
            authListeners.delete(listener);
            unsubscribeMock();
          },
        };
      },
    },
  };
});

const WORKSPACE_ID = "workspace-1";
const ENTRY_OF_A = "aaaaaaaa-0000-4000-8000-000000000001";
const ENTRY_OF_B = "bbbbbbbb-0000-4000-8000-000000000001";

const PROFILE_KEY = UserClient.QueryKeys.getProfile({
  workspaceId: WORKSPACE_ID as Workspace.Id,
});

/* oxlint-disable-next-line avandar/no-double-assertion --
 * useAuth reads only these members of the router, which TypeScript cannot
 * prove is enough.
 */
const router = {
  state: { location: { search: "" } },
  invalidate: vi.fn(),
  navigate: vi.fn(),
} as unknown as AnyRouter;

type Shown = { userId: string | undefined; entryIds: string[] };

function _createSession(userId: string): Session {
  return { user: { id: userId, email: `${userId}@example.com` } } as Session;
}

function _createEntry(options: {
  id: string;
  userId: string;
}): ConsentAuditEntry.T {
  return {
    id: options.id as ConsentAuditEntry.Id,
    userId: options.userId,
    workspaceId: WORKSPACE_ID,
    threadId: null,
    timestamp: Date.now(),
    decision: "approved",
    context: "user_message_text",
    mode: "clean",
    detectedPii: [],
    detectedBias: [],
    sourceColumn: null,
    valueCount: 0,
    contentLengthChars: null,
    warningShown: [],
    warningDismissed: [],
    suggestionUsed: null,
    patternLocale: "en",
    detectorVersion: "1.0.0",
    medicalTierTriggeredBy: null,
    typedConfirmationCorrect: null,
    ackTokenNonce: null,
  };
}

function _setConnection(isOnline: boolean): void {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(isOnline);
}

function _announce(
  options: Readonly<{ event: AuthChangeEvent; session?: Session }>,
): void {
  const { event, session } = options;
  act(() => {
    authListeners.forEach((listener) => {
      listener(event, session);
    });
  });
}

/** Shows the privacy log of whoever is signed in, and never unmounts it. */
function PrivacyLogProbe({ shown }: { shown: Shown[] }): JSX.Element {
  const { user } = useAuth(router);
  const [entries] = ConsentAuditEntryClient.useListConsentLog({
    workspaceId: WORKSPACE_ID,
  });
  const entryIds = (entries ?? []).map(prop("id"));
  shown.push({ userId: user?.id, entryIds });
  return (
    <p>
      {user?.id ?? "nobody"}: {entries ? entryIds.join(",") : "loading"}
    </p>
  );
}

function _renderProbe(): Shown[] {
  const shown: Shown[] = [];
  render(
    <QueryClientProvider client={AvaQueryClient}>
      <PrivacyLogProbe shown={shown} />
    </QueryClientProvider>,
  );
  return shown;
}

/** Saves a profile as an earlier visit of the app left it on disk. */
async function _saveProfileOf(userId: string): Promise<void> {
  const earlierClient = new QueryClient();
  earlierClient.setQueryData(PROFILE_KEY, { userId });
  await set(
    "avandar-react-query-cache",
    JSON.stringify({
      timestamp: Date.now(),
      buster: makeCacheBuster(undefined),
      clientState: dehydrate(earlierClient),
    }),
  );
  earlierClient.clear();
}

/** Opens the app and returns before the saved cache has been restored. */
function _renderWhileCacheIsRestored(): void {
  render(
    <AvandarQueryClientProvider userId={undefined}>
      <AuthRestoreProbe router={router} />
    </AvandarQueryClientProvider>,
  );
  expect(screen.getByText("restoring")).toBeInTheDocument();
}

describe("useAuth and the records on this computer", () => {
  beforeEach(async () => {
    AvaQueryClient.clear();
    SignedInPerson.setId(undefined);
    isManuallySignedOutMock.mockReturnValue(true);
    await AvaDexie.DB.ConsentAuditEntry.clear();
    await AvaDexie.DB.ConsentAuditEntry.bulkPut([
      _createEntry({ id: ENTRY_OF_A, userId: "person-a" }),
      _createEntry({ id: ENTRY_OF_B, userId: "person-b" }),
    ]);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await clear();
  });

  it.each([
    { connection: "online", isOnline: true },
    { connection: "offline", isOnline: false },
  ])(
    "never shows one person's log to the next person who signs in $connection",
    async ({ isOnline }) => {
      _setConnection(isOnline);
      const shown = _renderProbe();
      _announce({ event: "SIGNED_IN", session: _createSession("person-a") });
      await screen.findByText(`person-a: ${ENTRY_OF_A}`);

      _announce({ event: "SIGNED_OUT" });
      await screen.findByText("nobody:");
      _announce({ event: "SIGNED_IN", session: _createSession("person-b") });
      await screen.findByText(`person-b: ${ENTRY_OF_B}`);

      const shownToOthers = shown.filter(({ userId, entryIds }) => {
        return userId !== "person-a" && entryIds.includes(ENTRY_OF_A);
      });
      expect(shownToOthers).toEqual([]);
    },
  );

  it("forgets the log of a screen the previous person has left", async () => {
    _setConnection(true);
    _renderProbe();
    _announce({ event: "SIGNED_IN", session: _createSession("person-a") });
    const otherListKey = ConsentAuditEntryClient.QueryKeys.listConsentLog({
      workspaceId: "workspace-2",
    });
    AvaQueryClient.setQueryData(otherListKey, [{ id: ENTRY_OF_A }]);

    _announce({ event: "SIGNED_IN", session: _createSession("person-b") });

    expect(AvaQueryClient.getQueryData(otherListKey)).toBeUndefined();
  });

  it.each([
    { moment: "when the person changes", isSignedInFirst: true },
    { moment: "at the first sign-in", isSignedInFirst: false },
  ])(
    "keeps only the signed-in person's profile $moment",
    ({ isSignedInFirst }) => {
      _setConnection(true);
      _renderProbe();
      if (isSignedInFirst) {
        _announce({ event: "SIGNED_IN", session: _createSession("person-a") });
      }
      AvaQueryClient.setQueryData(PROFILE_KEY, { userId: "person-a" });

      _announce({ event: "SIGNED_IN", session: _createSession("person-b") });

      expect(AvaQueryClient.getQueryData(PROFILE_KEY)).toBeUndefined();
    },
  );

  it("keeps only the signed-in person's profile when the saved cache is restored after the sign-in", async () => {
    await _saveProfileOf("person-a");
    _renderWhileCacheIsRestored();
    _announce({ event: "SIGNED_IN", session: _createSession("person-b") });
    await screen.findByText("restored");

    expect(AvaQueryClient.getQueryData(PROFILE_KEY)).toBeUndefined();
  });

  it.each([
    { moment: "after the sign-in", isSignedInFirst: true },
    { moment: "before the sign-in", isSignedInFirst: false },
  ])(
    "keeps a person's own profile that the saved cache restores $moment",
    async ({ isSignedInFirst }) => {
      await _saveProfileOf("person-a");
      _renderWhileCacheIsRestored();
      if (isSignedInFirst) {
        _announce({ event: "SIGNED_IN", session: _createSession("person-a") });
      }
      await screen.findByText("restored");
      if (!isSignedInFirst) {
        _announce({ event: "SIGNED_IN", session: _createSession("person-a") });
      }

      expect(AvaQueryClient.getQueryData(PROFILE_KEY)).toEqual({
        userId: "person-a",
      });
    },
  );

  it("keeps a person's own profile from the saved cache when they open the app offline", () => {
    _setConnection(false);
    _renderProbe();
    AvaQueryClient.setQueryData(PROFILE_KEY, { userId: "person-a" });

    _announce({ event: "SIGNED_IN", session: _createSession("person-a") });

    expect(AvaQueryClient.getQueryData(PROFILE_KEY)).toEqual({
      userId: "person-a",
    });
  });

  it("keeps showing a person's own log when the session expires offline", async () => {
    _setConnection(false);
    isManuallySignedOutMock.mockReturnValue(false);
    _renderProbe();
    _announce({ event: "SIGNED_IN", session: _createSession("person-a") });
    await screen.findByText(`person-a: ${ENTRY_OF_A}`);

    _announce({ event: "SIGNED_OUT" });
    await act(async () => {
      await AvaQueryClient.resetQueries();
    });

    expect(
      await screen.findByText(`person-a: ${ENTRY_OF_A}`),
    ).toBeInTheDocument();
  });

  it("does not load the log again when the same person's session is renewed", async () => {
    _setConnection(true);
    _renderProbe();
    _announce({ event: "SIGNED_IN", session: _createSession("person-a") });
    await screen.findByText(`person-a: ${ENTRY_OF_A}`);
    const queryKey = ConsentAuditEntryClient.QueryKeys.listConsentLog({
      workspaceId: WORKSPACE_ID,
    });
    const countBefore = AvaQueryClient.getQueryState(queryKey)?.dataUpdateCount;

    _announce({
      event: "TOKEN_REFRESHED",
      session: _createSession("person-a"),
    });

    await waitFor(() => {
      expect(AvaQueryClient.isFetching({ queryKey })).toBe(0);
    });
    expect(AvaQueryClient.getQueryState(queryKey)?.dataUpdateCount).toBe(
      countBefore,
    );
  });
});
