import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { copyDataPage } from "@/clients/dataPages/drafts/copyDataPage/copyDataPage";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { makeCopyNameAndTitleFromTitle } from "@/clients/dataPages/drafts/makeCopyNameAndTitleFromTitle/makeCopyNameAndTitleFromTitle";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { reduceHeldVersions } from "./HeldVersions";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { HeldVersion } from "./HeldVersions";
import type { CopiedDataPage } from "@/clients/dataPages/drafts/copyDataPage/copyDataPage";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { I18n } from "@lingui/core";
import type { QueryClient } from "@tanstack/react-query";
import type { RefObject } from "react";

/** The author's stopped versions, shared by the notice and navigation guard. */
export type HeldVersions = {
  versions: readonly HeldVersion[];
  /** Only a workspace page in the web app can be copied. */
  canCopy: boolean;
  hold: (document: DataPageDocument.T, pageType: DataPageType) => void;
  /** Loads the newer page while keeping the held versions. */
  showTheirs: () => void;
  /** Shares pending copies by version and releases only stored versions. */
  keepAsCopy: (id: string) => Promise<CopiedDataPage>;
  /** Called only after the author explicitly chooses to delete this version. */
  drop: (id: string) => void;
};

type HeldVersionState = {
  mounted: RefObject<boolean>;
  versions: RefObject<HeldVersion[]>;
  dispatch: (action: Parameters<typeof reduceHeldVersions>[1]) => void;
};

function useHeldVersionState(): HeldVersionState {
  const mounted = useRef(true);
  const versions = useRef<HeldVersion[]>([]);
  const [, redraw] = useState(0);
  const dispatch = useCallback(
    (action: Parameters<typeof reduceHeldVersions>[1]) => {
      versions.current = reduceHeldVersions(versions.current, action);
      if (mounted.current) {
        redraw((value) => {
          return value + 1;
        });
      }
    },
    [],
  );
  useEffect(function trackHeldVersionMount() {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return { mounted, versions, dispatch };
}

async function _refreshCopiedPageLists(
  options: Readonly<{
    accountId: User.Id;
    currentAccountId: RefObject<User.Id | undefined>;
    page: DataPageIdentity;
    queryClient: QueryClient;
  }>,
): Promise<boolean> {
  const { accountId, currentAccountId, page, queryClient } = options;
  // A lost reply can hide a stored copy. Refresh only for its author.
  const current = await AuthClient.getCurrentSession().catch(() => {
    return undefined;
  });
  const sameAccount =
    current?.user.id === accountId && currentAccountId.current === accountId;
  if (sameAccount) {
    void queryClient.invalidateQueries({
      queryKey: DataPageClient.QueryKeys.getAll(),
    });
    void queryClient.invalidateQueries({
      queryKey: [...dataPageDraftKeys.summaries(page.workspaceId), accountId],
    });
  }
  return sameAccount;
}

type CopyVersionOptions = {
  page: DataPageIdentity;
  version: HeldVersion;
  accountId: User.Id;
  currentAccountId: RefObject<User.Id | undefined>;
  mounted: RefObject<boolean>;
  dispatch: HeldVersionState["dispatch"];
  queryClient: QueryClient;
  i18n: I18n;
};

async function _assertCopyAuthor(
  options: Readonly<
    Pick<CopyVersionOptions, "accountId" | "currentAccountId" | "mounted">
  >,
): Promise<void> {
  const { accountId, currentAccountId, mounted } = options;
  const session = await AuthClient.getCurrentSession();
  if (
    !mounted.current ||
    session?.user.id !== accountId ||
    currentAccountId.current !== accountId
  ) {
    throw new Error("The page's account is no longer signed in");
  }
}

async function _copyVersion(
  options: Readonly<CopyVersionOptions>,
): Promise<CopiedDataPage> {
  const { page, version, accountId, i18n } = options;
  await _assertCopyAuthor(options);
  const { name, title } = makeCopyNameAndTitleFromTitle({
    translate: (message) => {
      return i18n._(message);
    },
    title: version.document.header.title,
  });
  let copy: CopiedDataPage;
  let sameAccount: boolean;
  try {
    copy = await copyDataPage({
      sourceDataPageId: page.dataPageId,
      expectedAccountId: accountId,
      name,
      pageType: version.pageType,
      document: {
        ...version.document,
        header: { ...version.document.header, title },
      },
    });
  } finally {
    sameAccount = await _refreshCopiedPageLists(options);
  }
  if (!options.mounted.current || !sameAccount) {
    throw new Error("The page's account changed while its copy was stored");
  }
  options.dispatch({ type: "letGo", id: version.id });
  return {
    ...copy,
    ...(version.document.header.title.trim() === ""
      ? { selectTitle: true as const }
      : {}),
  };
}

type HoldCopyOptions = Omit<
  CopyVersionOptions,
  "version" | "page" | "accountId"
> & {
  page: DataPageIdentity | undefined;
  accountId: User.Id | undefined;
  versions: RefObject<HeldVersion[]>;
  pendingCopies: RefObject<Map<string, Promise<CopiedDataPage>>>;
  id: string;
};

function _keepAsCopy(
  options: Readonly<HoldCopyOptions>,
): Promise<CopiedDataPage> {
  const {
    page,
    versions,
    accountId,
    currentAccountId,
    mounted,
    pendingCopies,
    id,
  } = options;
  const version = versions.current.find((item) => {
    return item.id === id;
  });
  if (
    !page ||
    !version ||
    !accountId ||
    !mounted.current ||
    currentAccountId.current !== accountId
  ) {
    return Promise.reject(
      new Error("This held version is not available to the current account"),
    );
  }
  // Dismissing the leave dialog does not cancel a copy. The notice can
  // request that same version while the first request is still pending.
  const pending = pendingCopies.current.get(id);
  if (pending) {
    return pending;
  }
  const request = _copyVersion({
    ...options,
    page,
    version,
    accountId,
  }).finally(() => {
    pendingCopies.current.delete(id);
  });
  pendingCopies.current.set(id, request);
  return request;
}

type HeldVersionApiOptions = Omit<HoldCopyOptions, "id"> & {
  canCopy: boolean;
  onLoadAgain: () => void;
};

function _makeHeldVersionApi(
  options: Readonly<HeldVersionApiOptions>,
): HeldVersions {
  const { canCopy, versions, dispatch, onLoadAgain } = options;
  return {
    canCopy,
    // Guards also read synchronously after holding a newly refused save.
    get versions() {
      return versions.current;
    },
    hold: (document, pageType) => {
      dispatch({
        type: "hold",
        id: crypto.randomUUID(),
        document,
        pageType,
        heldAt: Date.now(),
      });
    },
    showTheirs: () => {
      dispatch({ type: "leaveScreen" });
      onLoadAgain();
    },
    keepAsCopy: (id) => {
      return _keepAsCopy({ ...options, id });
    },
    drop: (id) => {
      dispatch({ type: "letGo", id });
    },
  };
}

/**
 * Gives DataPageView controls to hold, show, copy, and release versions.
 * Keeps the versions across editor remounts under the opening account.
 */
export function useHeldVersions(
  options: Readonly<{
    page: DataPageIdentity | undefined;
    onLoadAgain: () => void;
  }>,
): HeldVersions {
  const { page, onLoadAgain } = options;
  const { i18n } = useLingui();
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const platform = usePlatformInfo();
  const [accountId] = useState(user?.id);
  const currentAccountId = useRef(user?.id);
  currentAccountId.current = user?.id;
  const state = useHeldVersionState();
  const pendingCopies = useRef(new Map<string, Promise<CopiedDataPage>>());
  return _makeHeldVersionApi({
    ...state,
    page,
    accountId,
    currentAccountId,
    queryClient,
    i18n,
    pendingCopies,
    canCopy: page !== undefined && platform === "web",
    onLoadAgain,
  });
}
