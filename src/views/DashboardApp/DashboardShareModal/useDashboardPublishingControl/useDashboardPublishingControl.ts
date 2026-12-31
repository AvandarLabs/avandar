import { constant } from "@avandar/utils";
import { useState } from "react";
import { PublishSettingsClient } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import { DashboardPublishingModule } from "@/views/DashboardApp/DashboardShareModal/DashboardPublishingModule/DashboardPublishingModule";
import { makeShareUrlsFromPublishTarget } from "@/views/DashboardApp/DashboardShareModal/makeShareUrlsFromPublishTarget/makeShareUrlsFromPublishTarget";
import { makeVanitySlugFromText } from "@/views/DashboardApp/DashboardShareModal/makeVanitySlugFromText/makeVanitySlugFromText";
import { usePrimaryPublishAction } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/usePrimaryPublishAction";
import { usePublishDashboardMutation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/usePublishDashboardMutation/usePublishDashboardMutation";
import { useSlugValidation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useSlugValidation/useSlugValidation";
import { useUnpublishDashboardMutation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useUnpublishDashboardMutation";
import { usePublishPlan } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishPlan";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { SavedPublishSettings } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import type { GeneralAccessValue } from "@/components/permissions/ShareResourceModal/GeneralAccessModule/GeneralAccessModule";
import type { PublishActionKind } from "@/views/DashboardApp/DashboardShareModal/DashboardPublishingModule/DashboardPublishingModule";
import type { SlugValidationState } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useSlugValidation/useSlugValidation.types";
import type { Dispatch, SetStateAction } from "react";

type SettingsStatus = "loading" | "ready" | "failed" | "newer_version";
type PublishPlanPreview = ReturnType<typeof usePublishPlan>;

type DashboardPublishingControl = SlugValidationState & {
  currentDashboard: Dashboard.T;
  targetVisibility: Dashboard.Visibility;
  actionKind: PublishActionKind;
  isBusy: boolean;
  shareUrls: ReturnType<typeof makeShareUrlsFromPublishTarget>;
  slugInput: string;
  normalisedSlug: string;
  publishSettings: PublishSettings.T | undefined;
  settingsStatus: SettingsStatus;
  publishPlan: PublishPlanPreview["plan"];
  chartPublishPlan: PublishPlanPreview["chartPlan"];
  sliceDatasets: PublishPlanPreview["sliceDatasets"];
  hasConfiguredDatasets: boolean;
  isPublishPlanLoading: boolean;
  publishPreviewIssue: PublishPlanPreview["issue"];
  onRetryPublishPreview: () => void;
  mapEditorColumnsStatus: PublishPlanPreview["mapEditorColumnsStatus"];
  onRetryMapEditorColumns: () => void;
  onSlugInputChange: (slugInput: string) => void;
  onPublishSettingsChange: (settings: PublishSettings.T) => void;
  onGeneralAccessChange: (value: GeneralAccessValue) => void;
  onPrimaryAction: () => void;
};

type PublishingFormState = {
  currentDashboard: Dashboard.T;
  setCurrentDashboard: Dispatch<SetStateAction<Dashboard.T>>;
  targetVisibility: Dashboard.Visibility;
  setTargetVisibility: Dispatch<SetStateAction<Dashboard.Visibility>>;
  slugInput: string;
  setSlugInput: Dispatch<SetStateAction<string>>;
  normalisedSlug: string;
};

type PublishSettingsState = {
  saved: SavedPublishSettings | undefined;
  settings: PublishSettings.T | undefined;
  status: SettingsStatus;
  setEditedSettings: Dispatch<SetStateAction<PublishSettings.T | undefined>>;
  onSettingsSaved: (saved: SavedPublishSettings) => void;
};

function usePublishSettingsState(
  dashboardId: Dashboard.Id,
): PublishSettingsState {
  const [opened, setOpened] = useState<SavedPublishSettings>();
  const [savedByThisDialog, setSavedByThisDialog] =
    useState<SavedPublishSettings>();
  const [editedSettings, setEditedSettings] = useState<PublishSettings.T>();
  const [loaded, , query] = PublishSettingsClient.useGetPublishSettings({
    dashboardId,
    useQueryOptions: { enabled: opened === undefined },
  });
  // Keep the version the author saw when opening. Only this dialog's saves
  // advance the token for its retries.
  if (
    opened === undefined &&
    loaded !== undefined &&
    !query.isFetching &&
    !query.isError
  ) {
    setOpened(loaded);
  }
  const saved = savedByThisDialog ?? opened;
  let status: SettingsStatus = "loading";
  if (saved !== undefined) {
    status = "ready";
  } else if (query.isError) {
    status =
      query.error instanceof PublishSettingsUnreadableError &&
      query.error.reason === "newer_version"
        ? "newer_version"
        : "failed";
  }
  return {
    saved,
    settings: editedSettings ?? saved?.settings,
    status,
    setEditedSettings,
    onSettingsSaved: setSavedByThisDialog,
  };
}

type PublishingMutations = {
  publishDashboard: (params: PublishDashboardParams) => void;
  unpublishDashboard: (params: { dashboardId: Dashboard.Id }) => void;
  isBusy: boolean;
};

// An editor save that lands between a publish's claim and its commit aborts the
// publish, so both take turns in the queue the editor saves through.
function useQueuedMutation<
  Params extends Readonly<{ dashboardId: Dashboard.Id }>,
>(
  mutateAsync: (params: Params) => Promise<unknown>,
): [mutate: (params: Params) => void, isWaiting: boolean] {
  const [isWaiting, setIsWaiting] = useState(false);
  const mutate = (params: Params): void => {
    setIsWaiting(true);
    DashboardSaveQueue.runDashboardWrite({
      dashboardId: params.dashboardId,
      work: () => {
        setIsWaiting(false);
        return mutateAsync(params);
      },
      // The mutation reports its own failure through `onError`.
    }).catch(constant(undefined));
  };
  return [mutate, isWaiting];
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
  return {
    currentDashboard,
    setCurrentDashboard,
    targetVisibility,
    setTargetVisibility,
    slugInput,
    setSlugInput,
    normalisedSlug,
  };
}

function usePublishingMutations({
  form,
  onPublishSuccess,
  onShareableLimitReached,
}: {
  form: PublishingFormState;
  onPublishSuccess: (params: PublishDashboardParams) => void;
  onShareableLimitReached: () => void;
}): PublishingMutations {
  const [publishMutation, isPublishing] = usePublishDashboardMutation({
    currentDashboard: form.currentDashboard,
    onPublished: (updatedDashboard, params) => {
      form.setCurrentDashboard(updatedDashboard);
      form.setSlugInput(updatedDashboard.slug ?? "");
      onPublishSuccess(params);
      form.setTargetVisibility(updatedDashboard.visibility);
    },
    onShareableLimitReached,
  });
  const [unpublishMutation, isUnpublishing] = useUnpublishDashboardMutation({
    currentDashboard: form.currentDashboard,
    onUnpublished: (updatedDashboard) => {
      form.setCurrentDashboard(updatedDashboard);
      form.setTargetVisibility(updatedDashboard.visibility);
    },
  });
  const [publishDashboard, isWaitingToPublish] = useQueuedMutation(
    publishMutation.async,
  );
  const [unpublishDashboard, isWaitingToUnpublish] = useQueuedMutation(
    unpublishMutation.async,
  );
  return {
    publishDashboard,
    unpublishDashboard,
    // A publish waiting its turn is busy too. A second one queued behind it
    // would carry an outdated settings version and be refused.
    isBusy:
      isPublishing ||
      isUnpublishing ||
      isWaitingToPublish ||
      isWaitingToUnpublish,
  };
}

type AssemblePublishingControlOptions = {
  actionKind: PublishActionKind;
  form: ReturnType<typeof usePublishingFormState>;
  mutations: ReturnType<typeof usePublishingMutations>;
  onPrimaryAction: () => void;
  preview: PublishPlanPreview;
  settingsState: ReturnType<typeof usePublishSettingsState>;
  shareUrls: ReturnType<typeof makeShareUrlsFromPublishTarget>;
  slugValidation: SlugValidationState;
};

function _assemblePublishingControl(
  options: Readonly<AssemblePublishingControlOptions>,
): DashboardPublishingControl {
  const { form, mutations, preview, settingsState, slugValidation } = options;
  return {
    currentDashboard: form.currentDashboard,
    targetVisibility: form.targetVisibility,
    actionKind: options.actionKind,
    isBusy: mutations.isBusy,
    shareUrls: options.shareUrls,
    slugInput: form.slugInput,
    normalisedSlug: form.normalisedSlug,
    publishSettings: settingsState.settings,
    settingsStatus: settingsState.status,
    publishPlan: preview.plan,
    chartPublishPlan: preview.chartPlan,
    sliceDatasets: preview.sliceDatasets,
    hasConfiguredDatasets: preview.hasConfiguredDatasets,
    isPublishPlanLoading: preview.isLoading,
    publishPreviewIssue: preview.issue,
    onRetryPublishPreview: preview.retry,
    mapEditorColumnsStatus: preview.mapEditorColumnsStatus,
    onRetryMapEditorColumns: preview.retryMapEditorColumns,
    onSlugInputChange: form.setSlugInput,
    onPublishSettingsChange: settingsState.setEditedSettings,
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

function useDashboardPublishDeps(
  options: Readonly<{
    dashboard: Dashboard.T;
    onShareableLimitReached: () => void;
  }>,
) {
  const form = usePublishingFormState(options.dashboard);
  const { currentDashboard, targetVisibility, normalisedSlug } = form;
  const settingsState = usePublishSettingsState(currentDashboard.id);
  const preview = usePublishPlan({
    dashboard: currentDashboard,
    targetVisibility,
    settings: settingsState.settings,
    savedSettings: settingsState.saved?.settings,
  });
  const mutations = usePublishingMutations({
    form,
    onPublishSuccess: (params) => {
      settingsState.setEditedSettings((edited) => {
        return edited === params.publishSettings?.settings ? undefined : edited;
      });
    },
    onShareableLimitReached: options.onShareableLimitReached,
  });
  const slugValidation = useSlugValidation({
    dashboardId: currentDashboard.id,
    normalisedSlug,
    targetVisibility,
  });
  const actionKind =
    DashboardPublishingModule.getPublishActionKindFromVisibilities({
      visibility: currentDashboard.visibility,
      targetVisibility,
    });
  return {
    actionKind,
    form,
    settingsState,
    preview,
    mutations,
    slugValidation,
  };
}

function usePublishShareUrls({
  currentDashboard,
  targetVisibility,
  normalisedSlug,
}: Readonly<{
  currentDashboard: Dashboard.T;
  targetVisibility: Dashboard.Visibility;
  normalisedSlug: string;
}>): ReturnType<typeof makeShareUrlsFromPublishTarget> {
  const workspace = useCurrentWorkspace();
  return makeShareUrlsFromPublishTarget({
    workspaceSlug: workspace.slug,
    dashboardId: currentDashboard.id,
    slug: normalisedSlug || currentDashboard.slug,
    visibility: targetVisibility === "public" ? "public" : "workspace",
  });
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
  const {
    actionKind,
    form,
    settingsState,
    preview,
    mutations,
    slugValidation,
  } = useDashboardPublishDeps(options);
  const { currentDashboard, targetVisibility, normalisedSlug } = form;
  const onPrimaryAction = usePrimaryPublishAction({
    actionKind,
    currentDashboard,
    ...slugValidation,
    isBusy: mutations.isBusy,
    isPublishPlanLoading: preview.isLoading,
    normalisedSlug,
    onSettingsSaved: settingsState.onSettingsSaved,
    plan: preview.plan,
    publishDashboard: mutations.publishDashboard,
    saved: settingsState.saved,
    settings: settingsState.settings,
    targetVisibility,
    unpublishDashboard: mutations.unpublishDashboard,
  });
  const shareUrls = usePublishShareUrls(form);
  return _assemblePublishingControl({
    actionKind,
    form,
    mutations,
    onPrimaryAction,
    preview,
    settingsState,
    shareUrls,
    slugValidation,
  });
}
