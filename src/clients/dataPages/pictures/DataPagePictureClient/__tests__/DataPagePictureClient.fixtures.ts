/** Mock storage, account and preparation responses for draft picture tests. */
import { vi } from "vitest";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";

const {
  bucket,
  storageFrom,
  tableFrom,
  select,
  eq,
  revisionHeader,
  revisionCheck,
  prepare,
  isDesktop,
  getCurrentSession,
} = vi.hoisted(() => {
  const bucketMock = {
    upload: vi.fn(),
    download: vi.fn(),
    copy: vi.fn(),
    exists: vi.fn(),
    list: vi.fn(),
    remove: vi.fn<(paths: string[]) => Promise<unknown>>(),
    throwOnError: vi.fn(),
    setHeader: vi.fn(),
  };
  return {
    bucket: bucketMock,
    storageFrom: vi.fn(),
    tableFrom: vi.fn(),
    select: vi.fn(),
    eq: vi.fn(),
    revisionHeader: vi.fn(),
    revisionCheck: vi.fn(),
    prepare: vi.fn<typeof PictureFiles.prepare>(),
    isDesktop: vi.fn<() => boolean>(),
    getCurrentSession: vi.fn(),
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: tableFrom, storage: { from: storageFrom } };
      },
    },
  };
});
vi.mock("$/platform/isDesktop", () => {
  return { isDesktop };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession } };
});
vi.mock("@/clients/dataPages/pictures/PictureFiles/PictureFiles", () => {
  return { PictureFiles: { prepare } };
});

/** Source draft folder used by the storage tests. */
export const PAGE_ID = "34000000-0000-4000-8000-000000000001" as DataPage.Id;
/** Second draft folder, such as the destination of a copy. */
export const OTHER_PAGE_ID =
  "34000000-0000-4000-8000-000000000002" as DataPage.Id;
/** Account that opens the draft picture session. */
export const ACCOUNT_ID = "34000000-0000-4000-8000-000000000006" as User.Id;
const OWNER_SESSION = { user: { id: ACCOUNT_ID }, access_token: "owner-token" };
/** Session used to simulate an account change. */
export const OTHER_SESSION = {
  /** Identity of the second account. */
  user: { id: "another-account" },
  /** Token belonging to the second account. */
  access_token: "other-token",
};
/** Stored name of the test PNG. */
export const PNG_ID = "34000000-0000-4000-8000-000000000003.png";
/** Stored name of the test JPEG. */
export const JPEG_ID = "34000000-0000-4000-8000-000000000004.jpg";
/** Stored name of the test WebP. */
export const WEBP_ID = "34000000-0000-4000-8000-000000000005.webp";
/** Original bytes passed to picture preparation. */
export const CHOSEN = new Blob(["chosen"], { type: "image/jpeg" });
/** Redrawn bytes that picture preparation returns. */
export const REDRAWN = new Blob(["redrawn"], { type: "image/png" });
/** Ready result returned by the picture preparation double. */
export const PREPARED = {
  /** The chosen file was redrawn successfully. */
  status: "ready",
  /** Encoded PNG and the dimensions returned by preparation. */
  picture: { blob: REDRAWN, type: "image/png", width: 2000, height: 1000 },
} as const;

/** Timestamp older than the picture cleanup grace period. */
export const OLD = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
/** Timestamp within the picture cleanup grace period. */
export const RECENT = new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString();
/** Inputs for cleanup of the stored draft revision. */
export const CLEANUP = {
  /** Draft folder to inspect. */
  dataPageId: PAGE_ID,
  /** Account that requested the cleanup. */
  expectedAccountId: ACCOUNT_ID,
  /** Stored draft JSON used to check references. */
  storedText: '{"blocks":[]}',
  /** Revision the cleanup must confirm on the server. */
  revision: 7,
  /** Last edit time of the stored revision. */
  draftUpdatedAt: OLD,
};

/** Page and claim used by the complete picture removal tests. */
export const DELETE_CLAIM = {
  /** Draft folder to remove. */
  dataPageId: PAGE_ID,
  /** Active page deletion revision. */
  claimRevision: "34000000-0000-4000-8000-000000000007",
};

/** Request doubles for the picture client and its draft sources. */
export const PictureStorageMocks = {
  /** Storage operations for the picture bucket. */
  bucket,
  /** Selects the storage bucket. */
  storageFrom,
  /** Opens the draft revision query. */
  tableFrom,
  /** Chooses fields for the revision check. */
  select,
  /** Adds filters for the draft and its revision. */
  eq,
  /** Pins the revision check to the initiating token. */
  revisionHeader,
  /** Returns the draft revision count. */
  revisionCheck,
  /** Redraws the chosen file. */
  prepare,
  /** Selects desktop or web behavior. */
  isDesktop,
  /** Returns the active storage session. */
  getCurrentSession,
};

/** Resets responses to a signed-in author with an empty picture folder. */
export function resetPictureStorageMocks(): void {
  vi.resetAllMocks();
  isDesktop.mockReturnValue(false);
  getCurrentSession.mockResolvedValue(OWNER_SESSION);
  prepare.mockResolvedValue(PREPARED);
  storageFrom.mockReturnValue(bucket);
  bucket.throwOnError.mockReturnValue(bucket);
  bucket.setHeader.mockReturnValue(bucket);
  bucket.upload.mockResolvedValue({ data: { path: PNG_ID }, error: null });
  bucket.list.mockResolvedValue({ data: [], error: null });
  bucket.remove.mockImplementation(async (paths) => {
    return {
      data: paths.map((name) => {
        return { name };
      }),
      error: null,
    };
  });

  const filters = {
    eq,
    setHeader: revisionHeader,
    throwOnError: revisionCheck,
  };
  tableFrom.mockReturnValue({ select });
  select.mockReturnValue(filters);
  eq.mockReturnValue(filters);
  revisionHeader.mockReturnValue(filters);
  revisionCheck.mockResolvedValue({ data: null, count: 1, error: null });
}

/** Picture client loaded after its collaborators are mocked. */
export const { DataPagePictureClient } =
  await import("@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient");
