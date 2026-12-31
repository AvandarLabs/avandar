import { useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { useEditorState } from "@tiptap/react";
import { useSyncExternalStore } from "react";
import { BlockActionRunner } from "@/views/DataPageView/editor/BlockActions/BlockActionRunner";
import { measureHandledBlock } from "@/views/DataPageView/page/BlockHandles/measureHandledBlock";
import css from "@/views/DataPageView/page/BlockMenu/BlockMenu.module.css";
import { BlockMenuItems } from "@/views/DataPageView/page/BlockMenu/BlockMenuItems";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { BlockActionContext } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { HandledBlock } from "@/views/DataPageView/page/BlockHandles/measureHandledBlock";
import type { ReactNode } from "react";

/** What the open menu acts on and where it goes, or nothing while closed. */
function useMenuTarget(): {
  context: BlockActionContext | undefined;
  block: HandledBlock | undefined;
} {
  const { editor, interactions } = useDataPageEditorSession();
  const { isMenuOpen } = useSyncExternalStore(
    interactions.subscribe,
    interactions.getSnapshot,
  );
  // Repeatable actions move the block while the menu is open.
  useEditorState({
    editor,
    selector: ({ transactionNumber }) => {
      return transactionNumber;
    },
  });
  const context = isMenuOpen
    ? BlockActionRunner.getViewContext(editor.view)
    : undefined;
  const { view } = editor;
  return {
    context,
    block: context && measureHandledBlock({ view, ...context }),
  };
}

/**
 * Everything that can be done to the place, size and look of the selected
 * block. Its grip opens it, and so do the menu keys, which makes it the
 * keyboard's way to arrange a page.
 */
export function BlockMenu(): ReactNode {
  const { t } = useLingui();
  const { editor, interactions } = useDataPageEditorSession();
  const { context, block } = useMenuTarget();
  return (
    <Menu
      opened={block !== undefined}
      position="bottom-start"
      middlewares={{ shift: { crossAxis: true, padding: 8 } }}
      width={260}
      returnFocus={false}
      clickOutsideEvents={["pointerdown", "mousedown", "touchstart"]}
      // Opened again while it is still fading, it would stay closed.
      transitionProps={{ exitDuration: 0 }}
      onClose={() => {
        interactions.closeMenu();
        editor.view.focus();
      }}
    >
      <Menu.Target>
        <div
          data-block-menu-open={block ? "" : undefined}
          className={css.blockMenuAnchor}
          style={{
            insetInlineStart: block?.inlineStart,
            top: block?.top,
            height: block?.lineHeight,
          }}
        />
      </Menu.Target>
      <Menu.Dropdown
        aria-label={t`Block options`}
        className={css.blockMenuDropdown}
      >
        {context ? <BlockMenuItems context={context} /> : null}
      </Menu.Dropdown>
    </Menu>
  );
}
