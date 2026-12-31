import { useState } from "react";
import { PublishSettingsClient } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsClient";
import { PublishSettingsUnreadableError } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsUnreadableError";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DataPagePublishingModule } from "@/views/DataPagesApp/DataPageShareModal/DataPagePublishingModule/DataPagePublishingModule";
import { makeShareUrlsFromPublishTarget } from "@/views/DataPagesApp/DataPageShareModal/makeShareUrlsFromPublishTarget/makeShareUrlsFromPublishTarget";
import { makeVanitySlugFromText } from "@/views/DataPagesApp/DataPageShareModal/makeVanitySlugFromText/makeVanitySlugFromText";
import { usePrimaryPublishAction } from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/usePrimaryPublishAction";
import { usePublishDataPageMutation } from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/usePublishDataPageMutation/usePublishDataPageMutation";
import { useSlugValidation } from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/useSlugValidation/useSlugValidation";
import { useUnpublishDataPageMutation } from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/useUnpublishDataPageMutation";
import { usePublishPlan } from "@/views/DataPagesApp/DataPageShareModal/usePublishPlan/usePublishPlan";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { PublishDataPageParams } from "@/clients/dataPages/DataPageClient/DataPageClient.types";
import type { SavedPublishSettings } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsClient";
import type { GeneralAccessValue } from "@/components/permissions/ShareResourceModal/GeneralAccessModule/GeneralAccessModule";
import type { PublishActionKind } from "@/views/DataPagesApp/DataPageShareModal/DataPagePublishingModule/DataPagePublishingModule";
import type { SlugValidationState } from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/useSlugValidation/useSlugValidation.types";
import type { Dispatch, SetStateAction } from "react";

type SettingsStatus = "loading" | "ready" | "failed" | "newer_version";
type PublishPlanPreview = ReturnType<typeof usePublishPlan>;

type DataPagePublishingControl = SlugValidationState & {
  currentDataPage: DataPage.T;
  targetVisibility: DataPage.Visibility;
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
  currentDataPage: DataPage.T;
  setCurrentDataPage: Dispatch<SetStateAction<DataPage.T>>;
  targetVisibility: DataPage.Visibility;
  setTargetVisibility: Dispatch<SetStateAction<DataPage.Visibility>>;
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
  dataPageId: DataPage.Id,
): PublishSettingsState {
  const [opened, setOpened] = useState<SavedPublishSettings>();
  const [savedByThisDialog, setSavedByThisDialog] =
    useState<SavedPublishSettings>();
  const [editedSettings, setEditedSettings] = useState<PublishSettings.T>();
  const [loaded, , query] = PublishSettingsClient.useGetPublishSettings({
    dataPageId,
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
  publishDataPage: ReturnType<typeof usePublishDataPageMutation>[0];
  unpublishDataPage: ReturnType<typeof useUnpublishDataPageMutation>[0];
  isBusy: boolean;
};

function usePublishingFormState(
  initialDataPage: DataPage.T,
): PublishingFormState {
  const [currentDataPage, setCurrentDataPage] = useState(initialDataPage);
  const [targetVisibility, setTargetVisibility] = useState<DataPage.Visibility>(
    () => {
      return DataPagePublishingModule.getInitialTargetVisibility(
        initialDataPage,
      );
    },
  );
  const [slugInput, setSlugInput] = useState(currentDataPage.slug ?? "");
  const normalisedSlug = makeVanitySlugFromText(slugInput);
  return {
    currentDataPage,
    setCurrentDataPage,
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
  onPublishSuccess: (params: PublishDataPageParams) => void;
  onShareableLimitReached: () => void;
}): PublishingMutations {
  const [publishDataPage, isPublishing] = usePublishDataPageMutation({
    currentDataPage: form.currentDataPage,
    onPublished: (updatedDataPage, params) => {
      form.setCurrentDataPage(updatedDataPage);
      form.setSlugInput(updatedDataPage.slug ?? "");
      onPublishSuccess(params);
      form.setTargetVisibility(updatedDataPage.visibility);
    },
    onShareableLimitReached,
  });
  const [unpublishDataPage, isUnpublishing] = useUnpublishDataPageMutation({
    currentDataPage: form.currentDataPage,
    onUnpublished: (updatedDataPage) => {
      form.setCurrentDataPage(updatedDataPage);
      form.setTargetVisibility(updatedDataPage.visibility);
    },
  });
  return {
    publishDataPage,
    unpublishDataPage,
    isBusy: isPublishing || isUnpublishing,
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
): DataPagePublishingControl {
  const { form, mutations, preview, settingsState, slugValidation } = options;
  return {
    currentDataPage: form.currentDataPage,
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
        DataPagePublishingModule.getTargetVisibilityFromGeneralAccessValue(
          value,
        ),
      );
    },
    onPrimaryAction: options.onPrimaryAction,
    ...slugValidation,
  };
}

function useDataPagePublishDeps(
  options: Readonly<{
    dataPage: DataPage.T;
    onShareableLimitReached: () => void;
  }>,
) {
  const form = usePublishingFormState(options.dataPage);
  const { currentDataPage, targetVisibility, normalisedSlug } = form;
  const settingsState = usePublishSettingsState(currentDataPage.id);
  const preview = usePublishPlan({
    dataPage: currentDataPage,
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
    dataPageId: currentDataPage.id,
    normalisedSlug,
    targetVisibility,
  });
  const actionKind =
    DataPagePublishingModule.getPublishActionKindFromVisibilities({
      visibility: currentDataPage.visibility,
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
  currentDataPage,
  targetVisibility,
  normalisedSlug,
}: Readonly<{
  currentDataPage: DataPage.T;
  targetVisibility: DataPage.Visibility;
  normalisedSlug: string;
}>): ReturnType<typeof makeShareUrlsFromPublishTarget> {
  const workspace = useCurrentWorkspace();
  return makeShareUrlsFromPublishTarget({
    workspaceSlug: workspace.slug,
    dataPageId: currentDataPage.id,
    slug: normalisedSlug || currentDataPage.slug,
    visibility: targetVisibility === "public" ? "public" : "workspace",
  });
}

/**
 * Owns everything about a data page's publication that the share modal needs.
 *
 * `onShareableLimitReached` is called when the database, not the UI gate, is
 * what refused the publish. The caller owns the upgrade modal, so the hook
 * reports the refusal rather than rendering anything itself.
 *
 * The target visibility is initialised from `getInitialTargetVisibility`: a
 * published data page opens on what is persisted, and a draft opens on the
 * General access shape already on the row, so an unrestricted draft is ready
 * to publish instead of showing a disabled Publish button next to "Anyone in
 * Data pages".
 *
 * The dropdown never writes visibility: it moves the target, and
 * `onPrimaryAction` is the only thing that calls the mutations.
 */
export function useDataPagePublishingControl(
  options: Readonly<{
    dataPage: DataPage.T;
    onShareableLimitReached: () => void;
  }>,
): DataPagePublishingControl {
  const {
    actionKind,
    form,
    settingsState,
    preview,
    mutations,
    slugValidation,
  } = useDataPagePublishDeps(options);
  const { currentDataPage, targetVisibility, normalisedSlug } = form;
  const onPrimaryAction = usePrimaryPublishAction({
    actionKind,
    currentDataPage,
    ...slugValidation,
    isBusy: mutations.isBusy,
    isPublishPlanLoading: preview.isLoading,
    normalisedSlug,
    onSettingsSaved: settingsState.onSettingsSaved,
    plan: preview.plan,
    publishDataPage: mutations.publishDataPage,
    saved: settingsState.saved,
    settings: settingsState.settings,
    targetVisibility,
    unpublishDataPage: mutations.unpublishDataPage,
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
