import { isDefined } from "@avandar/utils";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useCallback, useState } from "react";
import { ShareResourceModal } from "@/components/permissions/ShareResourceModal/ShareResourceModal";
import { SharingSettingsLoading } from "@/components/permissions/ShareResourceModal/SharingSettingsLoading";
import { useShareButtonState } from "@/components/permissions/useShareButtonState";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { PublishingActions } from "@/views/DataPagesApp/DataPageShareModal/PublishingActions/PublishingActions";
import { PublishingSection } from "@/views/DataPagesApp/DataPageShareModal/PublishingSection";
import { ShareableLimitReachedModal } from "@/views/DataPagesApp/DataPageShareModal/ShareableLimitReachedModal/ShareableLimitReachedModal";
import { useDataPagePublishingControl } from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/useDataPagePublishingControl";
import { useShareableDataPageLimit } from "@/views/DataPagesApp/DataPageShareModal/useShareableDataPageLimit/useShareableDataPageLimit";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ShareResourcePublishing } from "@/components/permissions/ShareResourceModal/ShareResourceModal.types";
import type { ShareableDataPageLimit } from "@/views/DataPagesApp/DataPageShareModal/useShareableDataPageLimit/useShareableDataPageLimit";
import type { Dispatch, ReactNode, SetStateAction } from "react";

type PublishingControl = ReturnType<typeof useDataPagePublishingControl>;

type Props = {
  dataPage: DataPage.T;
  /** Publishing copies the PERSISTED config, so unsaved edits block it. */
  hasUnsavedChanges: boolean;
  onClose: () => void;
};

/**
 * Every sentence `_getPublishBlockedReason` may return. Localised by the
 * component, because a module-level helper cannot call `useLingui`.
 */
type PublishBlockedCopy = {
  offline: string;
  unsavedChanges: string;
  settingsLoading: string;
  settingsFailed: string;
  newerSettings: string;
  publishBlocked: string;
  slugChecking: string;
  slugRejected: string;
  planLimit: string;
};

type PublishBlockedReason = {
  /** The sentence to show, or `undefined` when nothing blocks publishing. */
  reason: string | undefined;
  /**
   * Whether the PLAN is what blocks it, which is the only case where offering
   * an upgrade would actually unblock the button.
   */
  isBlockedByPlan: boolean;
};

type GetPublishBlockedReasonOptions = {
  isOffline: boolean;
  hasUnsavedChanges: boolean;
  isBlockedByLimit: boolean;
  publishing: PublishingControl;
  copy: PublishBlockedCopy;
};

/**
 * Why the primary publish action is unavailable, if it is.
 *
 * Mirrors the guard in `onPrimaryAction`: a slug that is still being checked,
 * or that the server has already rejected, would otherwise leave the button
 * enabled and clicking it silently do nothing.
 *
 * The plan comes last: offline and unsaved changes block whatever the plan
 * says, and offering an upgrade against those would be misleading, since
 * buying one would not unblock the button.
 */
function _getPublishBlockedReason(
  options: Readonly<GetPublishBlockedReasonOptions>,
): PublishBlockedReason {
  const { isOffline, hasUnsavedChanges, isBlockedByLimit, publishing, copy } =
    options;

  const settingsReasons: Record<
    PublishingControl["settingsStatus"],
    string | undefined
  > = {
    ready: undefined,
    loading: copy.settingsLoading,
    failed: copy.settingsFailed,
    newer_version: copy.newerSettings,
  };
  const isPublishing = publishing.targetVisibility !== "draft";
  const otherBlockedReason = [
    isOffline ? copy.offline : undefined,
    hasUnsavedChanges ? copy.unsavedChanges : undefined,
    isPublishing ? settingsReasons[publishing.settingsStatus] : undefined,
    isPublishing && publishing.isPublishPlanLoading
      ? copy.settingsLoading
      : undefined,
    isPublishing &&
    (publishing.publishPreviewIssue || publishing.publishPlan?.blockers.length)
      ? copy.publishBlocked
      : undefined,
    isPublishing && publishing.publishPlan === undefined
      ? copy.settingsLoading
      : undefined,
    publishing.normalisedSlug && publishing.hasPendingSlugCheck
      ? copy.slugChecking
      : undefined,
    publishing.normalisedSlug && publishing.isSlugRejected
      ? copy.slugRejected
      : undefined,
  ].find(isDefined);

  const isBlockedByPlan = otherBlockedReason === undefined && isBlockedByLimit;

  return {
    reason:
      otherBlockedReason ?? (isBlockedByPlan ? copy.planLimit : undefined),
    isBlockedByPlan,
  };
}

/**
 * `_getPublishBlockedReason` with its sentences localised. A hook rather than
 * arguments at the call site, so the component states WHAT blocks publishing
 * without also carrying every way of saying so.
 */
function usePublishBlockedReason(
  options: Readonly<{
    isOffline: boolean;
    hasUnsavedChanges: boolean;
    limit: ShareableDataPageLimit;
    publishing: PublishingControl;
  }>,
): PublishBlockedReason {
  const { t } = useLingui();
  const maxAllowed = options.limit.maxAllowed;
  return _getPublishBlockedReason({
    isOffline: options.isOffline,
    hasUnsavedChanges: options.hasUnsavedChanges,
    isBlockedByLimit: options.limit.isBlocked,
    publishing: options.publishing,
    copy: {
      offline: t`Unavailable offline`,
      unsavedChanges: t`You cannot publish while there are unsaved changes. Save first.`,
      settingsLoading: t`Loading what you chose to publish.`,
      settingsFailed: t`We couldn't load what you chose to publish. Close this window and try again.`,
      newerSettings: t`Reload Avandar to publish. These choices were saved by a newer version.`,
      publishBlocked: t`Fix the problems above before publishing.`,
      slugChecking: t`Checking whether that custom URL is available.`,
      slugRejected: t`Fix the custom URL before publishing.`,
      planLimit:
        maxAllowed === undefined
          ? t`Your plan does not allow sharing more dashboards.`
          : plural(maxAllowed, {
              one: "Your plan allows # shared or public dashboard.",
              other: "Your plan allows # shared or public dashboards.",
            }),
    },
  });
}

/** The data-page-only half of the generic share modal. */
function _getPublishingProps(
  options: Readonly<{
    publishing: PublishingControl;
    blocked: PublishBlockedReason;
    publicOptionDisabledReason: string | undefined;
    onUpgrade: () => void;
  }>,
): ShareResourcePublishing {
  const { publishing, blocked, publicOptionDisabledReason, onUpgrade } =
    options;
  return {
    targetVisibility: publishing.targetVisibility,
    currentVisibility: publishing.currentDataPage.visibility,
    publicOptionDisabledReason,
    section: <PublishingSection publishing={publishing} />,
    actions: (
      <PublishingActions
        actionKind={publishing.actionKind}
        isBusy={publishing.isBusy}
        isBlockedReason={blocked.reason}
        // Offered only when the plan is what is in the way, and only as a
        // button: opening the upgrade modal on render would interrupt someone
        // who came here to change a person's role.
        onUpgrade={blocked.isBlockedByPlan ? onUpgrade : undefined}
        onPrimaryAction={publishing.onPrimaryAction}
      />
    ),
    onGeneralAccessChange: publishing.onGeneralAccessChange,
  };
}

type DataPageShareModalState = {
  canPublishPublicly: boolean;
  canManageShares: boolean;
  isLoadingRole: boolean;
  isUpgradeModalOpened: boolean;
  setIsUpgradeModalOpened: Dispatch<SetStateAction<boolean>>;
  publishing: PublishingControl;
  limit: ShareableDataPageLimit;
  blocked: PublishBlockedReason;
};

function useDataPageShareModalState(
  options: Readonly<{ dataPage: DataPage.T; hasUnsavedChanges: boolean }>,
): DataPageShareModalState {
  const { dataPage, hasUnsavedChanges } = options;
  const offline = useOfflineGate();
  const canPublishPublicly = useHasPermission(
    "data_pages__can_publish_publicly",
  );
  // The same hook the Share button uses, so the "may I write share rows" rule
  // lives in one place. It opens at `editor` so an editor can publish, but
  // writing share rows stays admin-tier: the modal renders its sharing half
  // read-only rather than refusing to open.
  const { canManageShares, isLoadingRole } = useShareButtonState({
    resourceType: "data_page",
    resourceId: dataPage.id,
    minRole: "editor",
  });
  // Declared before the publishing hook because that hook needs the setter:
  // when the database refuses a publish the UI gate let through, the refusal
  // opens the same modal the gate's own Upgrade button opens.
  const [isUpgradeModalOpened, setIsUpgradeModalOpened] = useState(false);
  // Hoisted rather than written inline in the argument object: `useCallback`
  // called inside a literal still runs every render, and the literal is new
  // every render anyway, so inline buys no memoization at all.
  const onShareableLimitReached = useCallback(() => {
    setIsUpgradeModalOpened(true);
  }, []);
  const publishing = useDataPagePublishingControl({
    dataPage,
    onShareableLimitReached,
  });
  const limit = useShareableDataPageLimit({
    dataPage: publishing.currentDataPage,
    targetVisibility: publishing.targetVisibility,
  });
  const blocked = usePublishBlockedReason({
    isOffline: offline.isBlocked,
    hasUnsavedChanges,
    limit,
    publishing,
  });
  return {
    canPublishPublicly,
    canManageShares,
    isLoadingRole,
    isUpgradeModalOpened,
    setIsUpgradeModalOpened,
    publishing,
    limit,
    blocked,
  };
}

/**
 * The data page flavour of the share modal: the resource-generic modal plus
 * the publishing section it renders for data pages only.
 *
 * Only publishing is gated on unsaved changes and connectivity; sharing itself
 * keeps working, because a share write touches no snapshot.
 */
export function DataPageShareModal({
  dataPage,
  hasUnsavedChanges,
  onClose,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const state = useDataPageShareModalState({ dataPage, hasUnsavedChanges });

  // "Not an admin" and "we have not asked yet" are different answers, and
  // `canManageShares` collapses them into `false`. Rendering on the unknown
  // one would draw the sharing half read-only and then flip it editable when
  // the role RPC lands, which reads as the modal changing its mind about what
  // the user is allowed to do. This is the same line `ShareResourceModal`
  // shows while its own lookups are in flight.
  if (state.isLoadingRole) {
    return <SharingSettingsLoading />;
  }

  return (
    <>
      <ShareableLimitReachedModal
        subscription={state.limit.subscription}
        isOpened={state.isUpgradeModalOpened}
        onClose={() => {
          state.setIsUpgradeModalOpened(false);
        }}
      />
      <ShareResourceModal
        resourceName={dataPage.name}
        resourceType="data_page"
        resourceId={dataPage.id}
        canManageShares={state.canManageShares}
        onClose={onClose}
        publishing={_getPublishingProps({
          publishing: state.publishing,
          blocked: state.blocked,
          publicOptionDisabledReason: state.canPublishPublicly
            ? undefined
            : t`Only workspace admins can publish to the web.`,
          onUpgrade: () => {
            state.setIsUpgradeModalOpened(true);
          },
        })}
      />
    </>
  );
}
