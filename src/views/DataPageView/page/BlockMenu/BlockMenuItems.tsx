import { useLingui } from "@lingui/react/macro";
import { Menu, Text } from "@mantine/core";
import { useOs } from "@mantine/hooks";
import { Fragment } from "react";
import { BlockActions } from "@/views/DataPageView/editor/BlockActions/BlockActions";
import { BlockMenuItem } from "@/views/DataPageView/page/BlockMenu/BlockMenuItem";
import type { BlockActionContext } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { ReactNode } from "react";

type Props = { context: BlockActionContext };

/** The block menu's entries, with a line between each group. */
export function BlockMenuItems({ context }: Props): ReactNode {
  const { t } = useLingui();
  const modifiers = useOs() === "macos" ? "⌥⇧" : t`Alt+Shift+`;
  const items = BlockActions.all.flatMap((action) => {
    const state = action.getState(context);
    return state ? [{ action, state }] : [];
  });
  return items.map(({ action, state }, index) => {
    const { id, group, shortcut } = action;
    const isNewGroup = items[index - 1]?.action.group !== group;
    return (
      <Fragment key={id}>
        {isNewGroup && index > 0 ? <Menu.Divider /> : null}
        {isNewGroup && group === "look" ? (
          <Menu.Label>{t`Look`}</Menu.Label>
        ) : null}
        <BlockMenuItem
          action={action}
          context={context}
          isDisabled={state === "disabled"}
          rightSection={
            shortcut ? (
              <Text component="bdi" dir="ltr" size="xs" c="dimmed" aria-hidden>
                {modifiers}
                {shortcut}
              </Text>
            ) : undefined
          }
        />
      </Fragment>
    );
  });
}
