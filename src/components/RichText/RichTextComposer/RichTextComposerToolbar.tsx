import { useLingui } from "@lingui/react/macro";
import { RichTextEditor } from "@mantine/tiptap";
import { IconAt } from "@tabler/icons-react";
import classes from "@/components/RichText/RichTextComposer/RichTextComposer.module.css";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

type Props = {
  editor: Editor;
  isSaving: boolean;
  hasWorkspace: boolean;
};

/** Formatting and `@` mention toolbar for `RichTextComposer`. */
export function RichTextComposerToolbar(props: Readonly<Props>): ReactNode {
  const { editor, isSaving, hasWorkspace } = props;
  const { t } = useLingui();
  const mentionControlLabel = hasWorkspace
    ? t`Mention a teammate or link a dashboard, dataset, or case`
    : t`Mention a teammate`;

  return (
    <RichTextEditor.Toolbar className={classes.toolbar}>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.Bold disabled={isSaving} />
        <RichTextEditor.Italic disabled={isSaving} />
        <RichTextEditor.BulletList disabled={isSaving} />
        <RichTextEditor.OrderedList disabled={isSaving} />
        <RichTextEditor.Link disabled={isSaving} />
        <RichTextEditor.Code disabled={isSaving} />
        <RichTextEditor.Blockquote disabled={isSaving} />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.Control
          disabled={isSaving}
          aria-label={mentionControlLabel}
          title={mentionControlLabel}
          onClick={() => {
            editor.chain().focus().insertContent("@").run();
          }}
        >
          <IconAt size={16} stroke={1.75} />
        </RichTextEditor.Control>
      </RichTextEditor.ControlsGroup>
    </RichTextEditor.Toolbar>
  );
}
