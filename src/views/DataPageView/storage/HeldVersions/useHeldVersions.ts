import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { makeCopyTitle } from "@/clients/dataPages/drafts/makeCopyTitle/makeCopyTitle";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { reduceHeldVersions } from "./HeldVersions";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { HeldVersion } from "./HeldVersions";

/** The author's stopped versions, shared by the notice and navigation guard. */
export type HeldVersions = {
  versions: readonly HeldVersion[];
  /** Only a workspace page in the web app can be copied. */
  canCopy: boolean;
  hold: (document: DataPageDocument.T) => void;
  /** Loads the newer page while keeping the held versions. */
  showTheirs: () => void;
  /** Shares pending copies by version and releases only stored versions. */
  keepAsCopy: (id: string) => Promise<DataPage.Id>;
  /** Called only after the author explicitly chooses to delete this version. */
  drop: (id: string) => void;
};

/** Keeps conflict snapshots above editor remounts, bound to the opening account. */
export function useHeldVersions(options: Readonly<{
  page: DataPageIdentity | undefined;
  onLoadAgain: () => void;
}>): HeldVersions {
  const { page, onLoadAgain } = options;
  const { i18n } = useLingui();
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const platform = usePlatformInfo();
  const [accountId] = useState(user?.id);
  const currentAccountId = useRef(user?.id);
  currentAccountId.current = user?.id;
  const mounted = useRef(true);
  const versions = useRef<HeldVersion[]>([]);
  const pendingCopies = useRef(new Map<string, Promise<DataPage.Id>>());
  const [, redraw] = useState(0);
  const dispatch = useCallback((action: Parameters<typeof reduceHeldVersions>[1]) => {
    versions.current = reduceHeldVersions(versions.current, action);
    if (mounted.current) {
      redraw((value) => value + 1);
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return {
    canCopy: page !== undefined && platform === "web",
    // Guards also read synchronously after holding a newly refused save.
    get versions() { return versions.current; },
    hold: (document) => {
      dispatch({ type: "hold", id: crypto.randomUUID(), document, heldAt: Date.now() });
    },
    showTheirs: () => {
      dispatch({ type: "leaveScreen" });
      onLoadAgain();
    },
    keepAsCopy: (id) => {
      const version = versions.current.find((item) => item.id === id);
      if (!page || !version || !accountId || !mounted.current || currentAccountId.current !== accountId) {
        return Promise.reject(new Error("This held version is not available to the current account"));
      }
      // Dismissing the leave dialog does not cancel a copy. The notice can
      // request that same version while the first request is still pending.
      const pending = pendingCopies.current.get(id);
      if (pending) {
        return pending;
      }
      const copy = async () => {
        const session = await AuthClient.getCurrentSession();
        if (!mounted.current || session?.user.id !== accountId || currentAccountId.current !== accountId) {
          throw new Error("The page's account is no longer signed in");
        }
        const { name, title } = makeCopyTitle({ translate: (message) => i18n._(message), title: version.document.header.title });
        let dataPageId: DataPage.Id;
        let sameAccount: boolean;
        try {
          dataPageId = await DataPageDraftClient.createPageCopy({
            sourceDataPageId: page.dataPageId,
            expectedAccountId: accountId,
            name,
            document: { ...version.document, header: { ...version.document.header, title } },
          });
        } finally {
          // A lost reply can hide a stored copy. Refresh only for its author.
          const current = await AuthClient.getCurrentSession().catch(() => undefined);
          sameAccount = current?.user.id === accountId && currentAccountId.current === accountId;
          if (sameAccount) {
            void queryClient.invalidateQueries({ queryKey: DataPageClient.QueryKeys.getAll() });
            void queryClient.invalidateQueries({
              queryKey: [...dataPageDraftKeys.summaries(page.workspaceId), accountId],
            });
          }
        }
        if (!mounted.current || !sameAccount) {
          throw new Error("The page's account changed while its copy was stored");
        }
        dispatch({ type: "letGo", id });
        return dataPageId;
      };
      const request = copy().finally(() => {
        pendingCopies.current.delete(id);
      });
      pendingCopies.current.set(id, request);
      return request;
    },
    drop: (id) => { dispatch({ type: "letGo", id }); },
  };
}
