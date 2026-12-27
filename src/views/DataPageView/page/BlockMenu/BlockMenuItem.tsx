import { useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import {
  getBlockActionContext,
  runBlockAction,
} from "@/views/DataPageView/editor/BlockActions/runBlockAction";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

type Props = {
  action: BlockAction;
  context: BlockActionContext;
  isDisabled: boolean;

  /** The keys that do the same. */
  rightSection: ReactNode;
};

function _selectBlockMenuItem(options: {
  editor: Editor;
  interactions: PageInteractions;
  action: BlockAction;
  isDisabled: boolean;
}): void {
  const { editor, interactions, action, isDisabled } = options;
  if (isDisabled) {
    return;
  }
  const didRun = runBlockAction({
    view: editor.view,
    interactions,
    action,
    keepMenuOpen: true,
  });
  if (action.isRepeatable && didRun) {
    const after = getBlockActionContext(editor.state);
    if (!after || action.getState(after) === undefined) {
      interactions.closeMenu();
      editor.view.focus();
    }
  }
}

/** One entry of the block menu, with a check when it can be on. */
export function BlockMenuItem(props: Props): ReactNode {
  const { action, context, isDisabled, rightSection } = props;
  const { i18n } = useLingui();
  const { editor, interactions } = useDataPageEditorSession();
  const { id, icon: ActionIcon, label, isOn, isChoice, isRepeatable } = action;
  const onSelect = () => {
    _selectBlockMenuItem({ editor, interactions, action, isDisabled });
  };
  if (isOn) {
    const CheckableItem = isChoice ? Menu.RadioItem : Menu.CheckboxItem;
    return (
      <CheckableItem
        value={id}
        checked={isOn(context)}
        disabled={isDisabled}
        closeMenuOnClick={false}
        onChange={onSelect}
      >
        {i18n._(label)}
      </CheckableItem>
    );
  }
  return (
    <Menu.Item
      // Disabled for real, the arrow keys could not reach it any more.
      disabled={isDisabled && !isRepeatable}
      aria-disabled={isDisabled || undefined}
      data-disabled={isDisabled || undefined}
      closeMenuOnClick={!isRepeatable}
      leftSection={<ActionIcon size={16} aria-hidden />}
      rightSection={rightSection}
      onClick={onSelect}
    >
      {i18n._(label)}
    </Menu.Item>
  );
}
