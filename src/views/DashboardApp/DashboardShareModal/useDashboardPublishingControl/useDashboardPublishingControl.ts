import { useCallback, useState } from "react";
import { PublishSettingsClient } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DashboardPublishingModule } from "@/views/DashboardApp/DashboardShareModal/DashboardPublishingModule/DashboardPublishingModule";
import { makeShareUrlsFromPublishTarget } from "@/views/DashboardApp/DashboardShareModal/makeShareUrlsFromPublishTarget/makeShareUrlsFromPublishTarget";
import { makeVanitySlugFromText } from "@/views/DashboardApp/DashboardShareModal/makeVanitySlugFromText/makeVanitySlugFromText";
import { usePublishDashboardMutation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/usePublishDashboardMutation/usePublishDashboardMutation";
import { useSlugValidation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useSlugValidation/useSlugValidation";
import { useUnpublishDashboardMutation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useUnpublishDashboardMutation";
import { usePublishPlan } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishPlan";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { GeneralAccessValue } from "@/components/permissions/ShareResourceModal/GeneralAccessModule/GeneralAccessModule";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { SavedPublishSettings } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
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
  publishDashboard: ReturnType<typeof usePublishDashboardMutation>[0];
  unpublishDashboard: ReturnType<typeof useUnpublishDashboardMutation>[0];
  isBusy: boolean;
};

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
  const [publishDashboard, isPublishing] = usePublishDashboardMutation({
    currentDashboard: form.currentDashboard,
    onPublished: (updatedDashboard, params) => {
      form.setCurrentDashboard(updatedDashboard);
      form.setSlugInput(updatedDashboard.slug ?? "");
      onPublishSuccess(params);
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
    publishDashboard,
    unpublishDashboard,
    isBusy: isPublishing || isUnpublishing,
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
  const { currentDashboard, targetVisibility, normalisedSlug } = form;
  const { saved, settings, status, setEditedSettings, onSettingsSaved } =
    usePublishSettingsState(currentDashboard.id);
  const {
    plan,
    chartPlan: chartPublishPlan,
    sliceDatasets,
    isLoading: isPublishPlanLoading,
    issue: publishPreviewIssue,
    retry: onRetryPublishPreview,
    mapEditorColumnsStatus,
    retryMapEditorColumns: onRetryMapEditorColumns,
  } = usePublishPlan({
    dashboard: currentDashboard,
    targetVisibility,
    settings,
    savedSettings: saved?.settings,
  });
  const actionKind =
    DashboardPublishingModule.getPublishActionKindFromVisibilities({
      visibility: currentDashboard.visibility,
      targetVisibility,
    });
  const { publishDashboard, unpublishDashboard, isBusy } =
    usePublishingMutations({
      form,
      onPublishSuccess: (params) => {
        setEditedSettings((edited) => {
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
  const { hasPendingSlugCheck, isSlugRejected } = slugValidation;
  const onPrimaryAction = useCallback(() => {
    if (targetVisibility === "draft") {
      if (actionKind === "unpublish") {
        unpublishDashboard({ dashboardId: currentDashboard.id });
      }
      return;
    }
    if (
      isBusy ||
      isPublishPlanLoading ||
      !saved ||
      !settings ||
      !plan ||
      plan.blockers.length > 0 ||
      (normalisedSlug && (hasPendingSlugCheck || isSlugRejected))
    ) {
      return;
    }
    const slug = _buildSlugUpdate({
      normalisedSlug,
      currentSlug: currentDashboard.slug,
    });
    publishDashboard({
      dashboardId: currentDashboard.id,
      visibility: targetVisibility,
      ...(slug ? { slug } : {}),
      publishSettings: {
        settings,
        expectedUpdatedAt: saved.updatedAt,
        onSaved: onSettingsSaved,
      },
    });
  }, [
    actionKind,
    currentDashboard,
    hasPendingSlugCheck,
    isBusy,
    isPublishPlanLoading,
    isSlugRejected,
    normalisedSlug,
    onSettingsSaved,
    plan,
    publishDashboard,
    saved,
    settings,
    targetVisibility,
    unpublishDashboard,
  ]);
  const shareUrls = makeShareUrlsFromPublishTarget({
    workspaceSlug: workspace.slug,
    dashboardId: currentDashboard.id,
    slug: normalisedSlug || currentDashboard.slug,
    visibility: targetVisibility === "public" ? "public" : "workspace",
  });
  return {
    currentDashboard,
    targetVisibility,
    actionKind,
    isBusy,
    shareUrls,
    slugInput: form.slugInput,
    normalisedSlug,
    publishSettings: settings,
    settingsStatus: status,
    publishPlan: plan,
    chartPublishPlan,
    sliceDatasets,
    isPublishPlanLoading,
    publishPreviewIssue,
    onRetryPublishPreview,
    mapEditorColumnsStatus,
    onRetryMapEditorColumns,
    onSlugInputChange: form.setSlugInput,
    onPublishSettingsChange: setEditedSettings,
    onGeneralAccessChange: (value) => {
      form.setTargetVisibility(
        DashboardPublishingModule.getTargetVisibilityFromGeneralAccessValue(value),
      );
    },
    onPrimaryAction,
    ...slugValidation,
  };
}
