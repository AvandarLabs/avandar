import { Popover } from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";
import { useRef, useState } from "react";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import css from "@/views/DataPageView/page/TextToolbar/TextToolbar.module.css";
import { TextToolbarPanel } from "@/views/DataPageView/page/TextToolbar/TextToolbarPanel/TextToolbarPanel";
import { measureText } from "@/views/DataPageView/page/TextToolbar/useTextSelection";
import { useTextToolbar } from "@/views/DataPageView/page/TextToolbar/useTextToolbar";
import { useTextToolbarKeys } from "@/views/DataPageView/page/TextToolbar/useTextToolbarKeys";
import type { ReactNode } from "react";

/**
 * What can be done with the selected words, over them: formatting, a link, or
 * the address of the link the caret is in. The page keeps the focus until
 * someone goes into it with Alt+F10 or types a link.
 */
export function TextToolbar(): ReactNode {
  const { editor } = useDataPageEditorSession();
  const prefersReducedMotion = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const [hasFocus, setHasFocus] = useState(false);
  const { toolbar, onOpenLinkField } = useTextToolbar({ editor, hasFocus });
  useTextToolbarKeys({
    editor,
    onEnter: toolbar
      ? () => {
          panel.current?.querySelector<HTMLElement>("button, a")?.focus();
        }
      : undefined,
    onClose: toolbar?.onClose,
    onLink: onOpenLinkField,
  });
  return toolbar ? (
    <Popover
      opened
      position="top"
      withinPortal={false}
      closeOnClickOutside={false}
      closeOnEscape={false}
      middlewares={{ flip: true, shift: { padding: 8 } }}
      transitionProps={prefersReducedMotion ? { duration: 0 } : undefined}
    >
      <Popover.Target>
        <div
          aria-hidden
          className={css.textToolbarAnchor}
          style={measureText({ editor, ...toolbar.target })}
        />
      </Popover.Target>
      <TextToolbarPanel
        ref={panel}
        toolbar={toolbar}
        onFocusChange={setHasFocus}
        onLeave={() => {
          focusDataPage(editor);
        }}
      />
    </Popover>
  ) : null;
}
