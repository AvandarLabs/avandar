import { getIsOnline } from "@avandar/browser-utils";
import { Model } from "@avandar/models";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { CrosswalkClient } from "@/clients/crosswalks/CrosswalkClient";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { invalidateCrosswalkQueries } from "@/views/DataManagerApp/CrosswalkView/invalidateCrosswalkQueries";
import { useCrosswalkErrorMessage } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkErrorMessage/useCrosswalkErrorMessage";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CrosswalkAction } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { QueryClient } from "@tanstack/react-query";

/** Saves a draft whole; resolves true once it is saved. */
export type SaveCrosswalk = (draft: CrosswalkDraft.T) => Promise<boolean>;

type WriteOptions = Readonly<{
  draft: CrosswalkDraft.T;
  workspaceId: Workspace.Id;
  owner: Readonly<Pick<UserProfile.T, "userId" | "profileId">>;
}>;

/**
 * Creates the crosswalk row unless an earlier attempt already did. Resolves
 * true when it created it.
 */
async function _insertUnlessPresent(options: WriteOptions): Promise<boolean> {
  const { draft } = options;
  const existing = await CrosswalkClient.getById({ id: draft.crosswalkId });
  if (existing) {
    return false;
  }
  await CrosswalkClient.insert({
    data: Model.make("Crosswalk", {
      id: draft.crosswalkId,
      workspaceId: options.workspaceId,
      ownerId: options.owner.userId,
      ownerProfileId: options.owner.profileId,
      name: draft.name.trim(),
      description: draft.description,
      codesOutputAs: draft.codesOutputAs,
      addsSourceColumn: draft.addsSourceColumn,
    }),
  });
  return true;
}

/**
 * Writes a draft: for a new crosswalk the row first, then the contents in
 * one RPC. When the contents fail, a row this call created is removed
 * again, so the crosswalks list never gains an empty crosswalk.
 */
async function _writeDraft(options: WriteOptions): Promise<void> {
  const { draft } = options;
  const isInserted = draft.isSaved
    ? false
    : await _insertUnlessPresent(options);
  try {
    await CrosswalkClient.saveContents(CrosswalkDraft.toSavePayload(draft));
  } catch (error) {
    if (isInserted) {
      await CrosswalkClient.delete({ id: draft.crosswalkId }).catch(
        (deleteError: unknown) => {
          Logger.error(deleteError, {
            devMsg: "Removing an unsaved crosswalk failed",
          });
        },
      );
    }
    throw error;
  }
}

/** Marks the crosswalk queries stale without making the save wait. */
function _refreshAfterSave(queryClient: QueryClient): void {
  invalidateCrosswalkQueries(queryClient).catch((error: unknown) => {
    Logger.error(error, { devMsg: "Refreshing after a crosswalk save failed" });
  });
}

/**
 * How many of the crosswalk's layouts the user cannot see now that the save
 * landed, which can rise when a save keeps a layout for a hidden dataset.
 * Falls back to the draft's count when counting fails: the save itself
 * already succeeded.
 */
async function _countHiddenLayoutsAfterSave(
  draft: CrosswalkDraft.T,
): Promise<number> {
  try {
    return await CrosswalkClient.countHiddenLayouts({
      crosswalkId: draft.crosswalkId,
    });
  } catch (error) {
    Logger.error(error, {
      devMsg: "Counting hidden layouts after a crosswalk save failed",
    });
    return draft.hiddenLayoutCount;
  }
}

/**
 * Writes the draft, then tells the view it is saved, with the server's
 * hidden-layout count, and refreshes queries.
 */
async function _writeAndMarkSaved(
  options: WriteOptions &
    Readonly<{
      dispatch: (action: CrosswalkAction) => void;
      queryClient: QueryClient;
    }>,
): Promise<void> {
  await _writeDraft(options);
  const hiddenLayoutCount = await _countHiddenLayoutsAfterSave(options.draft);
  options.dispatch({
    type: "saved",
    draft: { ...options.draft, isSaved: true, hiddenLayoutCount },
  });
  _refreshAfterSave(options.queryClient);
}

/**
 * Saves the crosswalk's draft whole, then dispatches `saved` and marks the
 * crosswalk queries stale. A second save while one is in flight is
 * ignored, a save while offline says so and sends nothing, and a refusal
 * is explained from its hint. Never navigates: `useCrosswalkFlow` does.
 */
export function useSaveCrosswalk(
  dispatch: (action: CrosswalkAction) => void,
): [save: SaveCrosswalk, isSaving: boolean] {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const [userProfile] = useCurrentUserProfile();
  const queryClient = useQueryClient();
  const toErrorMessage = useCrosswalkErrorMessage();
  const isSavingRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const save: SaveCrosswalk = async (draft) => {
    if (isSavingRef.current) {
      return false;
    }
    if (!userProfile) {
      notifyError(t`Your profile is still loading. Try again.`);
      return false;
    }
    if (!getIsOnline()) {
      notifyError(t`You're offline. Reconnect to save this.`);
      return false;
    }
    isSavingRef.current = true;
    setIsSaving(true);
    try {
      await _writeAndMarkSaved({
        draft,
        workspaceId: workspace.id,
        owner: userProfile,
        dispatch,
        queryClient,
      });
      return true;
    } catch (error) {
      Logger.error(error, { devMsg: "Saving a crosswalk failed" });
      notifyError(toErrorMessage(error));
      return false;
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };
  return [save, isSaving];
}
