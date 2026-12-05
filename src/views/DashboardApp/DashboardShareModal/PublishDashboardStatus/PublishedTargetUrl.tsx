import { Code, Group } from "@mantine/core";
import { useRef, useState } from "react";
import { ShareUrlActions } from "@/views/DashboardApp/DashboardShareModal/ShareUrlActions";
import { VanitySlugField } from "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugField";
import { ChangeUrlButton } from "./ChangeUrlButton";
import { doesVanitySlugChangeInvalidatePreviousUrl } from "./doesVanitySlugChangeInvalidatePreviousUrl";
import { openVanitySlugChangeConfirmModal } from "./openVanitySlugChangeConfirmModal";
import css from "./PublishDashboardStatus.module.css";
import { PublishedUrlEditorActions } from "./PublishedUrlEditorActions";
import type { VanitySlugFieldProps } from "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugField";
import type { ReactNode } from "react";

type Props = {
  targetUrl: string;
  pathPrefix: string;
  vanitySlug: VanitySlugFieldProps | undefined;
};

function _saveEditedVanitySlug(
  options: Readonly<{
    previousSlug: string;
    nextSlug: string;
    onCommit: () => void;
  }>,
): void {
  if (
    doesVanitySlugChangeInvalidatePreviousUrl({
      previousSlug: options.previousSlug,
      nextSlug: options.nextSlug,
    })
  ) {
    openVanitySlugChangeConfirmModal({ onConfirm: options.onCommit });
    return;
  }
  options.onCommit();
}

type PublishedUrlEditState = {
  isEditingUrl: boolean;
  onStartEditing: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
};

function usePublishedUrlEditState(
  vanitySlug: VanitySlugFieldProps | undefined,
): PublishedUrlEditState {
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const slugAtEditStartRef = useRef(vanitySlug?.slugInput ?? "");

  const onStartEditing = (): void => {
    if (!vanitySlug) {
      return;
    }
    slugAtEditStartRef.current = vanitySlug.slugInput;
    setIsEditingUrl(true);
  };

  const onSaveEdit = (): void => {
    if (!vanitySlug) {
      return;
    }
    _saveEditedVanitySlug({
      previousSlug: slugAtEditStartRef.current,
      nextSlug: vanitySlug.slugInput,
      onCommit: () => {
        setIsEditingUrl(false);
      },
    });
  };

  const onCancelEdit = (): void => {
    vanitySlug?.onChange(slugAtEditStartRef.current);
    setIsEditingUrl(false);
  };

  return { isEditingUrl, onStartEditing, onSaveEdit, onCancelEdit };
}

/**
 * Displays a published URL, with sharing and path editing when available.
 * Use it, for example, to show a dashboard's published link in its sharing
 * dialog.
 */
export function PublishedTargetUrl(props: Readonly<Props>): ReactNode {
  const { targetUrl, pathPrefix, vanitySlug } = props;
  const edit = usePublishedUrlEditState(vanitySlug);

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
    </Group>
  );
}
