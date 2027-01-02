/**
 * The module mocks and cleanup that the tests of a repeated post share, with
 * the composer helpers. The helpers are passed on from here so that the mocks
 * are in place before the composer loads.
 */
import { afterEach, vi } from "vitest";

const { isOnline, signedInUser } = vi.hoisted(() => {
  return {
    isOnline: { value: true },
    signedInUser: { id: "u1" as string | undefined },
  };
});

vi.mock("@/lib/hooks/browser/useIsOnline/useIsOnline", () => {
  return {
    useIsOnline: () => {
      return isOnline.value;
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return signedInUser.id === undefined
        ? undefined
        : { id: signedInUser.id };
    },
  };
});

// A Mantine toast leaves a timer that can outlive this file.
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});

// Loaded here, after the mocks, so that the composer gets the mocked modules
// whatever order a test file imports in.
/** Records the error notices that the composer shows. */
const { notifyError } = await import("@/utils/notifications/notify");
const composerFixtures =
  await import("@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/__tests__/CaseActivityComposer.fixtures");

export { notifyError };
/** The composer helpers, for the tests to use. */
export const {
  wrapper,
  storeDraft,
  readDraftText,
  getEditor,
  typeInBox,
  deleteFirstCharacter,
  waitUntilDraftIs,
  spyOnInsert,
  spyOnFeedRefresh,
  postAndSettle,
  COMPOSER,
  OTHER_CASE_COMPOSER,
  DELETED_COMMENT,
  REFUSAL,
} = composerFixtures;

afterEach(() => {
  isOnline.value = true;
  signedInUser.id = "u1";
  vi.restoreAllMocks();
  vi.mocked(notifyError).mockClear();
  window.localStorage.clear();
});
