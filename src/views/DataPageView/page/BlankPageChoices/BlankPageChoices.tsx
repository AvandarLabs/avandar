import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { closeHistory } from "@tiptap/pm/history";
import { useEditorState } from "@tiptap/react";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { ReactNode } from "react";

/**
 * One-click ways to start an empty page. They go away with the first text or
 * block, and come back when the page is emptied.
 */
export function BlankPageChoices(): ReactNode {
  const { i18n, t } = useLingui();
  const { editor } = useDataPageEditorSession();
  const isEmpty = useEditorState({
    editor,
    selector: () => {
      const { doc } = editor.state;
      return (
        doc.childCount === 1 &&
        doc.child(0).type.name === "paragraph" &&
        doc.child(0).content.size === 0
      );
    },
  });
  return isEmpty ? (
    <Group role="group" aria-label={t`Start with`} gap="xs" mt="lg" ml={-8}>
      {InsertItems.suggested.map(({ id, label, icon: Icon, makeBlock }) => {
        return (
          <Button
            key={id}
            variant="subtle"
            color="neutral"
            size="compact-sm"
            leftSection={<Icon size={16} stroke={1.75} aria-hidden />}
            onClick={() => {
              const { tr } = editor.state;
              insertDataPageBlock(tr, { block: makeBlock(), position: 0 });
              editor.view.dispatch(closeHistory(tr));
              editor.view.focus();
            }}
          >
            {i18n._(label)}
          </Button>
        );
      })}
    </Group>
  ) : null;
}
