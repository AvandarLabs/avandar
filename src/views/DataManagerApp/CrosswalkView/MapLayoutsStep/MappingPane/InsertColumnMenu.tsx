import { Trans } from "@lingui/react/macro";
import { Button, Menu } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.module.css";
import type { ReactNode } from "react";

type Props = {
  columnNames: readonly string[];
  onInsert: (name: string) => void;
};

/** Menu inserting a layout column placeholder into a Combine formula. */
export function InsertColumnMenu(props: Readonly<Props>): ReactNode {
  return (
    <Menu position="bottom-start" shadow="md">
      <Menu.Target>
        <Button
          variant="default"
          size="compact-xs"
          leftSection={<IconPlus size={12} aria-hidden />}
        >
          <Trans>Insert column</Trans>
        </Button>
      </Menu.Target>
      <Menu.Dropdown className={css.insertColumnList}>
        {props.columnNames.map((name) => {
          return (
            <Menu.Item
              key={name}
              onClick={() => {
                props.onInsert(name);
              }}
            >
              {name}
            </Menu.Item>
          );
        })}
      </Menu.Dropdown>
    </Menu>
  );
}
