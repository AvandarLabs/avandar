/** Who the section says set up the locations, as sessions and reads change. */
import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { settle } from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, cleanup, screen } from "@/test-utils";
import {
  renderKnownSection,
  renderSection,
  sectionMocks,
  SET_UP_BY,
  setUpSectionTest,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import type { User } from "$/models/User/User";
import type {
  CatalogReadsDeferred,
  CatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002" as User.Id;
const DATE_ONLY = "Dec 20, 2026";
const NAME_AND_DATE = "Sam Rivera on Dec 20, 2026";
/** What every cached member list is under. */
const MEMBERS_KEY = ["WorkspaceClient", "getUsersForWorkspace"];

type Members = ReadonlyArray<typeof SET_UP_BY>;

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpSectionTest();
  harness.assertMembershipMock.mockImplementation(async () => {
    return LocationReadScope.getAuthenticatedUserId();
  });
});

afterEach(tearDownSectionTest);

/** Holds every later read of the members until the caller answers it. */
function _holdMembers(): CatalogReadsDeferred<Members> {
  const members = createDeferred<Members>();
  sectionMocks.getMembers.mockReturnValue(members.promise);
  return members;
}

/**
 * Names who set up the locations, then starts a session whose own read of the
 * members is held. Returns that read and every text shown since.
 */
async function _startSessionWithHeldMembers(
  userId: User.Id,
): Promise<{ members: CatalogReadsDeferred<Members>; shownTexts: string[] }> {
  const { shownTexts } = await renderKnownSection();
  const members = _holdMembers();
  act(() => {
    LocationReadScope.onAuthChange("SIGNED_IN", userId);
  });
  await screen.findByText("3 addresses");
  await settle();
  expect(sectionMocks.getMembers).toHaveBeenCalledTimes(2);
  return { members, shownTexts };
}

describe("who set up the locations, in a new session", () => {
  it.each([
    { who: "the same person", userId: LOCATED_USER_ID },
    { who: "another person", userId: OTHER_USER_ID },
  ])(
    "is only dated until the members are read after $who signs in",
    async ({ userId }) => {
      const { members, shownTexts } =
        await _startSessionWithHeldMembers(userId);

      expect(screen.getByText(DATE_ONLY)).toBeInTheDocument();
      expect(shownTexts.join("")).not.toContain("Sam Rivera");

      await act(async () => {
        members.resolve([SET_UP_BY]);
      });

      expect(await screen.findByText(NAME_AND_DATE)).toBeInTheDocument();
    },
  );

  it.each([
    {
      why: "that person is no longer a member",
      answer: (members: CatalogReadsDeferred<Members>) => {
        members.resolve([]);
      },
    },
    {
      why: "the members cannot be read",
      answer: (members: CatalogReadsDeferred<Members>) => {
        members.reject(new Error("unavailable"));
      },
    },
  ])("is never named from the last session when $why", async ({ answer }) => {
    const { members, shownTexts } =
      await _startSessionWithHeldMembers(LOCATED_USER_ID);

    await act(async () => {
      answer(members);
    });
    await settle();

    expect(screen.getByText(DATE_ONLY)).toBeInTheDocument();
    expect(shownTexts.join("")).not.toContain("Sam Rivera");
  });

  it("leaves the members out of the cache that the next page restores", async () => {
    await renderKnownSection();

    const lists = harness.queryClient
      .getQueryCache()
      .findAll({ queryKey: MEMBERS_KEY });

    expect(
      lists.map(({ meta }) => {
        return meta;
      }),
    ).toEqual([{ persist: false }]);
  });
});

describe("who set up the locations, in the same session", () => {
  it("is still named once everything settles after a reconnect", async () => {
    await renderKnownSection();

    act(() => {
      LocationReadScope.onReconnect();
    });
    await screen.findByText("3 addresses");
    await settle();

    expect(screen.getByText(NAME_AND_DATE)).toBeInTheDocument();
  });

  it.each([
    {
      when: "an expired list is read again",
      reread: () => {
        return harness.queryClient.refetchQueries({ queryKey: MEMBERS_KEY });
      },
    },
    {
      // `useAuth` does this for every auth event, and returning to the tab
      // is one: the auth client then reports the same session once more.
      when: "the person returns to the tab",
      reread: () => {
        return harness.queryClient.invalidateQueries({
          queryKey: ["WorkspaceClient"],
        });
      },
    },
  ])("stays named while $when", async ({ reread }) => {
    const { shownTexts } = await renderKnownSection();
    const members = _holdMembers();

    act(() => {
      void reread();
    });
    await settle();
    expect(sectionMocks.getMembers).toHaveBeenCalledTimes(2);
    expect(screen.getByText(NAME_AND_DATE)).toBeInTheDocument();
    await act(async () => {
      members.resolve([{ ...SET_UP_BY }]);
    });
    await settle();

    expect(screen.getByText(NAME_AND_DATE)).toBeInTheDocument();
    expect(shownTexts).toEqual([]);
  });

  it("stays named offline, also when the page is opened again", async () => {
    await renderKnownSection();
    onlineManager.setOnline(false);
    sectionMocks.isOnline = false;

    cleanup();
    renderSection();

    expect(await screen.findByText(NAME_AND_DATE)).toBeInTheDocument();
    expect(sectionMocks.getMembers).toHaveBeenCalledTimes(1);
  });
});
