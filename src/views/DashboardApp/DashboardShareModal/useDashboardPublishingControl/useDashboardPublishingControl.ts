import { constant } from "@avandar/utils";
import { useCallback, useState } from "react";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import { DashboardPublishingModule } from "@/views/DashboardApp/DashboardShareModal/DashboardPublishingModule/DashboardPublishingModule";
import { makeShareUrlsFromPublishTarget } from "@/views/DashboardApp/DashboardShareModal/makeShareUrlsFromPublishTarget/makeShareUrlsFromPublishTarget";
import { makeVanitySlugFromText } from "@/views/DashboardApp/DashboardShareModal/makeVanitySlugFromText/makeVanitySlugFromText";
import { usePublishDashboardMutation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/usePublishDashboardMutation/usePublishDashboardMutation";
import { useSlugValidation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useSlugValidation/useSlugValidation";
import { useUnpublishDashboardMutation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useUnpublishDashboardMutation";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import type { GeneralAccessValue } from "@/components/permissions/ShareResourceModal/GeneralAccessModule/GeneralAccessModule";
import type { PublishSliceConfig } from "@/models/Dashboard/PublishSliceConfig/PublishSliceConfig";
import type { PublishActionKind } from "@/views/DashboardApp/DashboardShareModal/DashboardPublishingModule/DashboardPublishingModule";
import type { SlugValidationState } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useSlugValidation/useSlugValidation.types";
import type { Dispatch, SetStateAction } from "react";

type DashboardPublishingControl = SlugValidationState & {
  currentDashboard: Dashboard.T;
  targetVisibility: Dashboard.Visibility;
  actionKind: PublishActionKind;
  isBusy: boolean;
  shareUrls: ReturnType<typeof makeShareUrlsFromPublishTarget>;
  slugInput: string;
  normalisedSlug: string;
  publishConfig: PublishSliceConfig.Dashboard;
  onSlugInputChange: (slugInput: string) => void;
  onPublishConfigChange: (config: PublishSliceConfig.Dashboard) => void;
  onGeneralAccessChange: (value: GeneralAccessValue) => void;
  onPrimaryAction: () => void;
};

function _buildSlugUpdate({
  normalisedSlug,
  currentSlug,
}: {
  normalisedSlug: string;
  currentSlug: string | undefined;
}): { action: "set"; value: string } | { action: "clear" } | undefined {
  if (normalisedSlug) {
    return { action: "set", value: normalisedSlug };
  }
  if (currentSlug) {
    return { action: "clear" };
  }
  return undefined;
}

type PublishingFormState = {
  currentDashboard: Dashboard.T;
  setCurrentDashboard: Dispatch<SetStateAction<Dashboard.T>>;
  targetVisibility: Dashboard.Visibility;
  setTargetVisibility: Dispatch<SetStateAction<Dashboard.Visibility>>;
  slugInput: string;
  setSlugInput: Dispatch<SetStateAction<string>>;
  normalisedSlug: string;
  publishConfig: PublishSliceConfig.Dashboard;
  setPublishConfig: Dispatch<SetStateAction<PublishSliceConfig.Dashboard>>;
};

type PublishingMutations = {
  publishDashboard: (
    params: Parameters<typeof DashboardClient.publishDashboard>[0],
  ) => void;
  unpublishDashboard: (
    params: Parameters<typeof DashboardClient.unpublishDashboard>[0],
  ) => void;
  isBusy: boolean;
};

// An editor save that lands between a publish's claim and its commit aborts the
// publish, so both take turns in the queue the editor saves through.
function _makeQueuedMutation<
  Params extends Readonly<{ dashboardId: Dashboard.Id }>,
>(
  mutateAsync: (params: Params) => Promise<unknown>,
): (params: Params) => void {
  return (params) => {
    DashboardSaveQueue.runDashboardWrite({
      dashboardId: params.dashboardId,
      work: () => {
        return mutateAsync(params);
      },
      // The mutation reports its own failure through `onError`.
    }).catch(constant(undefined));
  };
}

function usePublishingFormState(
  initialDashboard: Dashboard.T,
): PublishingFormState {
  const [currentDashboard, setCurrentDashboard] = useState(initialDashboard);
  const [targetVisibility, setTargetVisibility] =
    useState<Dashboard.Visibility>(() => {
      return DashboardPublishingModule.getInitialTargetVisibility(
        initialDashboard,
      );
    });
  const [slugInput, setSlugInput] = useState(currentDashboard.slug ?? "");
  const normalisedSlug = makeVanitySlugFromText(slugInput);
  const [publishConfig, setPublishConfig] = useState(() => {
    return DashboardSliceBuilder.readDashboardPublishConfig(
      currentDashboard.config,
    );
  });
  return {
    currentDashboard,
    setCurrentDashboard,
    targetVisibility,
    setTargetVisibility,
    slugInput,
    setSlugInput,
    normalisedSlug,
    publishConfig,
    setPublishConfig,
  };
}

type PrimaryPublishActionOptions = {
  actionKind: PublishActionKind;
  currentDashboard: Dashboard.T;
  targetVisibility: Dashboard.Visibility;
  normalisedSlug: string;
  hasPendingSlugCheck: boolean;
  isSlugRejected: boolean;
  publishConfig: PublishSliceConfig.Dashboard;
  publishDashboard: PublishingMutations["publishDashboard"];
  unpublishDashboard: PublishingMutations["unpublishDashboard"];
};

function _executePrimaryPublishAction(
  options: Readonly<PrimaryPublishActionOptions>,
): void {
  const {
    actionKind,
    currentDashboard,
    targetVisibility,
    normalisedSlug,
    hasPendingSlugCheck,
    isSlugRejected,
    publishConfig,
    publishDashboard,
    unpublishDashboard,
  } = options;
  // Both draft-targeting kinds live here, so the branch below narrows the
  // target to a published visibility without an assertion: a future kind
  // that targets `draft` becomes a compile error rather than a bad request.
  if (targetVisibility === "draft") {
    if (actionKind === "unpublish") {
      unpublishDashboard({ dashboardId: currentDashboard.id });
    }
    return;
  }
  // Publishing over a slug the server has already rejected, or has not
  // answered on yet, buys a generic failure toast in place of the inline
  // error the user is looking at. This is checked after the unpublish branch
  // so a slug the user is about to discard cannot block unpublishing.
  if (normalisedSlug && (hasPendingSlugCheck || isSlugRejected)) {
    return;
  }
  // Every remaining kind is a publish to the target; only the label differs.
  const slugUpdate = _buildSlugUpdate({
    normalisedSlug,
    currentSlug: currentDashboard.slug,
  });
  publishDashboard({
    dashboardId: currentDashboard.id,
    visibility: targetVisibility,
    ...(slugUpdate ? { slug: slugUpdate } : {}),
    publishConfig,
  });
}

function usePrimaryPublishAction(
  options: Readonly<PrimaryPublishActionOptions>,
): () => void {
  const {
    actionKind,
    currentDashboard,
    targetVisibility,
    normalisedSlug,
    hasPendingSlugCheck,
    isSlugRejected,
    publishConfig,
    publishDashboard,
    unpublishDashboard,
  } = options;
  return useCallback((): void => {
    _executePrimaryPublishAction({
      actionKind,
      currentDashboard,
      targetVisibility,
      normalisedSlug,
      hasPendingSlugCheck,
      isSlugRejected,
      publishConfig,
      publishDashboard,
      unpublishDashboard,
    });
  }, [
    actionKind,
    currentDashboard,
    hasPendingSlugCheck,
    isSlugRejected,
    normalisedSlug,
    publishConfig,
    publishDashboard,
    targetVisibility,
    unpublishDashboard,
  ]);
}

function usePublishingMutations({
  form,
  onShareableLimitReached,
}: {
  form: PublishingFormState;
  onShareableLimitReached: () => void;
}): PublishingMutations {
  const [publishDashboard, isPublishing] = usePublishDashboardMutation({
    currentDashboard: form.currentDashboard,
    onPublished: (updatedDashboard) => {
      form.setCurrentDashboard(updatedDashboard);
      form.setSlugInput(updatedDashboard.slug ?? "");
      form.setTargetVisibility(updatedDashboard.visibility);
    },
    onShareableLimitReached,
  });
  const [unpublishDashboard, isUnpublishing] = useUnpublishDashboardMutation({
    currentDashboard: form.currentDashboard,
    onUnpublished: (updatedDashboard) => {
      form.setCurrentDashboard(updatedDashboard);
      form.setTargetVisibility(updatedDashboard.visibility);
    },
  });
  return {
    publishDashboard: _makeQueuedMutation(publishDashboard.async),
    unpublishDashboard: _makeQueuedMutation(unpublishDashboard.async),
    isBusy: isPublishing || isUnpublishing,
  };
}

type BuildPublishingControlResultOptions = {
  form: ReturnType<typeof usePublishingFormState>;
  workspaceSlug: string;
  actionKind: PublishActionKind;
  isBusy: boolean;
  slugValidation: SlugValidationState;
  onPrimaryAction: () => void;
};

function _buildPublishingControlResult(
  options: Readonly<BuildPublishingControlResultOptions>,
): DashboardPublishingControl {
  const { form, workspaceSlug, actionKind, isBusy, slugValidation } = options;
  const shareUrls = makeShareUrlsFromPublishTarget({
    workspaceSlug,
    dashboardId: form.currentDashboard.id,
    slug: form.normalisedSlug || form.currentDashboard.slug,
    visibility: form.targetVisibility === "public" ? "public" : "workspace",
  });
  return {
    currentDashboard: form.currentDashboard,
    targetVisibility: form.targetVisibility,
    actionKind,
    isBusy,
    shareUrls,
    slugInput: form.slugInput,
    normalisedSlug: form.normalisedSlug,
    publishConfig: form.publishConfig,
    onSlugInputChange: form.setSlugInput,
    onPublishConfigChange: form.setPublishConfig,
    onGeneralAccessChange: (value) => {
      form.setTargetVisibility(
        DashboardPublishingModule.getTargetVisibilityFromGeneralAccessValue(
          value,
        ),
      );
    },
    onPrimaryAction: options.onPrimaryAction,
    ...slugValidation,
  };
}

/**
 * Owns everything about a dashboard's publication that the share modal needs.
 *
 * `onShareableLimitReached` is called when the database, not the UI gate, is
 * what refused the publish. The caller owns the upgrade modal, so the hook
 * reports the refusal rather than rendering anything itself.
 *
 * The target visibility is initialised from `getInitialTargetVisibility`: a
 * published dashboard opens on what is persisted, and a draft opens on the
 * General access shape already on the row, so an unrestricted draft is ready
 * to publish instead of showing a disabled Publish button next to "Anyone in
 * Dashboards".
 *
 * The dropdown never writes visibility: it moves the target, and
 * `onPrimaryAction` is the only thing that calls the mutations.
 */
export function useDashboardPublishingControl(
  options: Readonly<{
    dashboard: Dashboard.T;
    onShareableLimitReached: () => void;
  }>,
): DashboardPublishingControl {
  const workspace = useCurrentWorkspace();
  const form = usePublishingFormState(options.dashboard);
  const actionKind =
    DashboardPublishingModule.getPublishActionKindFromVisibilities({
      visibility: form.currentDashboard.visibility,
      targetVisibility: form.targetVisibility,
    });
  const { publishDashboard, unpublishDashboard, isBusy } =
    usePublishingMutations({
      form,
      onShareableLimitReached: options.onShareableLimitReached,
    });
  // Called unconditionally and before the return: spreading a hook call inside
  // the returned object literal works but hides a hook in an expression, which
  // the lint rules and the next reader both object to.
  const slugValidation = useSlugValidation({
    dashboardId: form.currentDashboard.id,
    normalisedSlug: form.normalisedSlug,
    targetVisibility: form.targetVisibility,
  });
  const onPrimaryAction = usePrimaryPublishAction({
    actionKind,
    currentDashboard: form.currentDashboard,
    targetVisibility: form.targetVisibility,
    normalisedSlug: form.normalisedSlug,
    hasPendingSlugCheck: slugValidation.hasPendingSlugCheck,
    isSlugRejected: slugValidation.isSlugRejected,
    publishConfig: form.publishConfig,
    publishDashboard,
    unpublishDashboard,
  });
  return _buildPublishingControlResult({
    form,
    workspaceSlug: workspace.slug,
    actionKind,
    isBusy,
    slugValidation,
    onPrimaryAction,
  });
}
