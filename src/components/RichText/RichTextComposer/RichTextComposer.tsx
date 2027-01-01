import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { RichTextEditor } from "@mantine/tiptap";
import { useMemo } from "react";
import classes from "@/components/RichText/RichTextComposer/RichTextComposer.module.css";
import { RichTextComposerFooter } from "@/components/RichText/RichTextComposer/RichTextComposerFooter";
import { useRichTextComposer } from "@/components/RichText/RichTextComposer/useRichTextComposer";
import { RichTextMembersContext } from "@/components/RichText/RichTextMembersContext";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { MentionCandidate } from "@/components/RichText/UserMention/filterMentionCandidates";
import type { RichTextEditorLabels } from "@mantine/tiptap";
import type { ReactNode } from "react";

type Props = {
  /** Accessible name of the editing area. */
  label: string;
  placeholder: string;
  initialContent?: RichTextDocument.T;
  mentionCandidates: readonly MentionCandidate[];

  /**
   * The workspace to search for dashboards, datasets, and other gadgets
   * from the `@` menu. Without it the menu offers only members.
   */
  workspaceId?: string;
  submitLabel: ReactNode;
  isSubmitting: boolean;
  /** Blocks submitting while keeping the text editable, for example offline. */
  isSubmitBlocked?: boolean;
  /** Content above the editing area, such as an offline notice. */
  notice?: ReactNode;
  /**
   * Resolves `true` when the document was saved, which clears the editor.
   * Resolving `false` or rejecting keeps the text so it can be retried.
   */
  onSubmit: (
    document: RichTextDocument.T,
    plainText: string,
  ) => Promise<boolean>;
  onChange?: (document: RichTextDocument.T) => void;
  /**
   * Calls the listener with each document that is saved, also by another
   * editor of the same draft, for example one that was closed before its save
   * finished. This editor empties itself if it still holds that document,
   * unless it is saving: then `onSubmit` decides. Must keep its identity
   * between renders.
   */
  subscribeToSaved?: (
    onSaved: (savedDocument: RichTextDocument.T) => void,
  ) => () => void;
  onCancel?: () => void;
};

/** Translated names for the toolbar controls and the link editor. */
function useEditorLabels(): Partial<RichTextEditorLabels> {
  const { t } = useLingui();
  return useMemo(() => {
    return {
      boldControlLabel: t`Bold`,
      italicControlLabel: t`Italic`,
      bulletListControlLabel: t`Bullet list`,
      orderedListControlLabel: t`Numbered list`,
      linkControlLabel: t`Link`,
      codeControlLabel: t`Code`,
      blockquoteControlLabel: t`Quote`,
      linkEditorInputLabel: t`Link address`,
      linkEditorInputPlaceholder: t`https://example.org`,
      linkEditorExternalLink: t`Open link in a new tab`,
      linkEditorInternalLink: t`Open link in the same tab`,
      linkEditorSave: t`Save`,
    };
  }, [t]);
}

/**
 * The rich text editor used to write and edit comments: markdown shortcuts,
 * markdown paste, an `@` menu of workspace members and gadgets to link or
 * embed, and Mod-Enter to submit. While a submit is in flight the text is
 * read-only, so nothing typed during the save is lost when it clears.
 */
export function RichTextComposer(props: Props): ReactNode {
  const { t } = useLingui();
  const labels = useEditorLabels();
  const composer = useRichTextComposer({
    ...props,
    isSubmitBlocked: props.isSubmitBlocked ?? false,
  });

  return (
    <RichTextMembersContext.Provider value={composer.membersLookup}>
      <RichTextEditor
        editor={composer.editor}
        className={classes.editor}
        labels={labels}
      >
        {props.notice}
        <RichTextEditor.Content className={classes.content} />
        {composer.hasDisallowedLink ? (
          <Text size="xs" c="danger" role="alert" className={classes.error}>
            {t`Some links in this update are not allowed. Use web or email links.`}
          </Text>
        ) : null}
        <RichTextComposerFooter
          editor={composer.editor}
          hasWorkspace={Boolean(props.workspaceId)}
          isSaving={composer.isSaving}
          isSubmitting={props.isSubmitting}
          isSubmitDisabled={composer.isSubmitDisabled}
          plainTextLength={composer.plainTextLength}
          isOverLimit={composer.isOverLimit}
          submitLabel={props.submitLabel}
          onCancel={props.onCancel}
          onSubmitClick={composer.onSubmitClick}
        />
      </RichTextEditor>
    </RichTextMembersContext.Provider>
  );
}
