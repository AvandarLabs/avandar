import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Group, Tooltip } from "@mantine/core";
import { IconArrowBackUp, IconArrowForwardUp } from "@tabler/icons-react";
import { redoDepth, undoDepth } from "@tiptap/pm/history";
import { useEditorState } from "@tiptap/react";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { formatShortcut } from "@/views/DataPageView/page/formatShortcut";
import { usePageView } from "@/views/DataPageView/page/PageView/PageViewContext";
import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";

function _historyDepth(editor: Editor): { canUndo: boolean; canRedo: boolean } {
  return {
    canUndo: undoDepth(editor.state) > 0,
    canRedo: redoDepth(editor.state) > 0,
  };
}

/** Undo and redo for everything on the page, including its title. */
export function UndoRedoButtons(): ReactNode {
  const { t } = useLingui();
  const { editor, isReadOnly } = useDataPageEditorSession();
  const { isReadingOnly } = usePageView();
  const { canUndo, canRedo } = useEditorState({
    editor,
    selector: () => {
      return _historyDepth(editor);
    },
  });
  const undoKeys = formatShortcut(["mod", "Z"]);
  const redoKeys = formatShortcut(["mod", "shift", "Z"]);
  return (
    <Group gap={0} wrap="nowrap">
      <Tooltip label={t`Undo ${undoKeys}`}>
        <ActionIcon
          variant="subtle"
          color="neutral"
          aria-label={t`Undo`}
          disabled={isReadOnly || isReadingOnly || !canUndo}
          onClick={() => {
            editor.commands.undo();
          }}
        >
          <IconArrowBackUp size={18} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label={t`Redo ${redoKeys}`}>
        <ActionIcon
          variant="subtle"
          color="neutral"
          aria-label={t`Redo`}
          disabled={isReadOnly || isReadingOnly || !canRedo}
          onClick={() => {
            editor.commands.redo();
          }}
        >
          <IconArrowForwardUp size={18} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
