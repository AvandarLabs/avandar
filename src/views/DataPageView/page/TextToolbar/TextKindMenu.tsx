import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Button, Menu } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { useEditorState } from "@tiptap/react";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { changeTextKind } from "@/views/DataPageView/page/TextToolbar/changeTextKind";
import {
  TEXT_KINDS,
  TextKind,
} from "@/views/DataPageView/page/TextToolbar/TextKind/TextKind";
import type { SelectedTextKind } from "@/views/DataPageView/page/TextToolbar/TextKind/TextKind";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

const KIND_LABELS: Record<SelectedTextKind, MessageDescriptor> = {
  text: msg`Text`,
  heading1: msg`Large heading`,
  heading2: msg`Medium heading`,
  heading3: msg`Small heading`,
  heading4: msg`Smallest heading`,
  quote: msg`Quote`,
  mixed: msg`Mixed`,
};

/** Names what kind of text is selected, and changes it. */
export function TextKindMenu(): ReactNode {
  const { i18n } = useLingui();
  const { editor } = useDataPageEditorSession();
  const selected = useEditorState({
    editor,
    selector: () => {
      return TextKind.getSelected(editor.state);
    },
  });
  return (
    <Menu withinPortal={false} position="bottom-start">
      <Menu.Target>
        <Button
          variant="subtle"
          color="neutral"
          size="compact-sm"
          rightSection={<IconChevronDown size={14} aria-hidden />}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
        >
          {i18n._(KIND_LABELS[selected])}
        </Button>
      </Menu.Target>
      <Menu.Dropdown miw={180}>
        {TEXT_KINDS.map((kind) => {
          return (
            <Menu.RadioItem
              key={kind}
              value={kind}
              checked={kind === selected}
              closeMenuOnClick
              onChange={() => {
                changeTextKind(editor, kind);
              }}
            >
              {i18n._(KIND_LABELS[kind])}
            </Menu.RadioItem>
          );
        })}
      </Menu.Dropdown>
    </Menu>
  );
}
