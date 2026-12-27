import { useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { runBlockAction } from "@/views/DataPageView/editor/BlockActions/runBlockAction";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { ReactNode } from "react";

type Props = {
  action: BlockAction;
  context: BlockActionContext;
  isDisabled: boolean;

  /** The keys that do the same. */
  rightSection: ReactNode;
};

/** One entry of the block menu, with a check when it can be on. */
export function BlockMenuItem(props: Props): ReactNode {
  const { action, context, isDisabled, rightSection } = props;
  const { i18n } = useLingui();
  const { editor, interactions } = useDataPageEditorSession();
  const { id, icon: ActionIcon, label, isOn, isChoice, isRepeatable } = action;
  const onSelect = () => {
    runBlockAction({ view: editor.view, interactions, action });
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
      color={id === "delete" ? "danger" : undefined}
      leftSection={<ActionIcon size={16} aria-hidden />}
      rightSection={rightSection}
      onClick={onSelect}
    >
      {i18n._(label)}
    </Menu.Item>
  );
}
