import { useLingui } from "@lingui/react/macro";
import { Code, Group } from "@mantine/core";
import { useRef, useState } from "react";
import { ShareConfirmModal } from "@/components/permissions/ShareResourceModal/ShareConfirmModal/ShareConfirmModal";
import { ShareUrlActions } from "@/views/DashboardApp/DashboardShareModal/ShareUrlActions";
import { VanitySlugField } from "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugField";
import { ChangeUrlButton } from "./ChangeUrlButton";
import { doesVanitySlugChangeInvalidatePreviousUrl } from "./doesVanitySlugChangeInvalidatePreviousUrl";
import css from "./PublishDashboardStatus.module.css";
import { PublishedUrlEditorActions } from "./PublishedUrlEditorActions";
import type { VanitySlugFieldProps } from "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugField";
import type { ReactNode } from "react";

type Props = {
  targetUrl: string;
  pathPrefix: string;
  vanitySlug?: VanitySlugFieldProps;
  /**
   * Whether the path is being edited. The caller holds this because the publish
   * button has to wait until the edit is saved or cancelled.
   */
  isEditingUrl: boolean;
  onEditingUrlChange: (isEditingUrl: boolean) => void;
};

type PublishedUrlEditState = {
  isEditingUrl: boolean;
  onStartEditing: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  isConfirmingReplace: boolean;
  onConfirmReplace: () => void;
  onCancelReplace: () => void;
};

/** The open state of the confirmation shown before a URL is replaced. */
function useReplaceUrlConfirmState(
  onReplaced: () => void,
): Pick<
  PublishedUrlEditState,
  "isConfirmingReplace" | "onConfirmReplace" | "onCancelReplace"
> & { onAskToReplace: () => void } {
  const [isConfirmingReplace, setIsConfirmingReplace] = useState(false);

  const onAskToReplace = (): void => {
    setIsConfirmingReplace(true);
  };

  const onConfirmReplace = (): void => {
    setIsConfirmingReplace(false);
    onReplaced();
  };

  const onCancelReplace = (): void => {
    setIsConfirmingReplace(false);
  };

  return {
    isConfirmingReplace,
    onAskToReplace,
    onConfirmReplace,
    onCancelReplace,
  };
}

function usePublishedUrlEditState(
  props: Readonly<Props>,
): PublishedUrlEditState {
  const { vanitySlug, isEditingUrl, onEditingUrlChange } = props;
  const { onAskToReplace, ...replaceConfirm } = useReplaceUrlConfirmState(
    () => {
      onEditingUrlChange(false);
    },
  );
  const slugAtEditStartRef = useRef(vanitySlug?.slugInput ?? "");

  const onStartEditing = (): void => {
    if (!vanitySlug) {
      return;
    }
    slugAtEditStartRef.current = vanitySlug.slugInput;
    onEditingUrlChange(true);
  };

  const onSaveEdit = (): void => {
    if (!vanitySlug) {
      return;
    }
    if (
      doesVanitySlugChangeInvalidatePreviousUrl({
        previousSlug: slugAtEditStartRef.current,
        nextSlug: vanitySlug.slugInput,
      })
    ) {
      onAskToReplace();
      return;
    }
    onEditingUrlChange(false);
  };

  const onCancelEdit = (): void => {
    vanitySlug?.onChange(slugAtEditStartRef.current);
    onEditingUrlChange(false);
  };

  return {
    isEditingUrl,
    onStartEditing,
    onSaveEdit,
    onCancelEdit,
    ...replaceConfirm,
  };
}

/**
 * Displays a published URL, with sharing and path editing when available.
 * Use it, for example, to show a dashboard's published link in its sharing
 * dialog.
 */
export function PublishedTargetUrl(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { targetUrl, pathPrefix, vanitySlug } = props;
  const edit = usePublishedUrlEditState(props);

  if (!vanitySlug) {
    return (
      <Code block className={css.publishDashboardStatusTargetUrl}>
        {targetUrl}
      </Code>
    );
  }

  const canSave =
    !vanitySlug.hasPendingCheck &&
    (vanitySlug.isAccepted || !vanitySlug.normalisedSlug);

  return (
    <Group gap="xs" wrap="nowrap" align="center">
      {edit.isEditingUrl ? (
        <VanitySlugField {...vanitySlug} urlPrefix={pathPrefix} />
      ) : (
        <Code w="100%" block className={css.publishDashboardStatusTargetUrl}>
          {targetUrl}
        </Code>
      )}
      {edit.isEditingUrl ? (
        <PublishedUrlEditorActions
          canSave={canSave}
          onSave={edit.onSaveEdit}
          onCancel={edit.onCancelEdit}
        />
      ) : (
        <ChangeUrlButton onClick={edit.onStartEditing} />
      )}
      <ShareUrlActions url={targetUrl} />
      <ShareConfirmModal
        isOpen={edit.isConfirmingReplace}
        title={t`Change custom URL?`}
        body={t`The previous URL will become invalid and unreachable. Anyone using the old link will no longer be able to reach this dashboard.`}
        confirmLabel={t`Replace URL`}
        onConfirm={edit.onConfirmReplace}
        onCancel={edit.onCancelReplace}
      />
    </Group>
  );
}
