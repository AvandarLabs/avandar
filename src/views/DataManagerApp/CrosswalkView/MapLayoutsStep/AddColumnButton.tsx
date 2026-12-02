import { Trans } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { uuid } from "$/lib/uuid";
import { AddColumnForm } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/AddColumnForm";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkAction } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { Dispatch, ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  dispatch: Dispatch<CrosswalkAction>;
};

/**
 * Add a column to the combined dataset: a small form for its name and
 * type. A name another column has, ignoring case, or the source column's
 * name while it is added, is refused with the reason. The new column has
 * no fill in any layout until the user gives it one.
 */
export function AddColumnButton({
  draft,
  dispatch,
}: Readonly<Props>): ReactNode {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Popover
      opened={isOpen}
      onChange={setIsOpen}
      position="bottom-start"
      shadow="md"
      trapFocus
    >
      <Popover.Target>
        <Button
          variant="subtle"
          size="compact-sm"
          leftSection={<IconPlus size={14} aria-hidden />}
          onClick={() => {
            setIsOpen((wasOpen) => {
              return !wasOpen;
            });
          }}
        >
          <Trans>Add a column to the combined dataset</Trans>
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <AddColumnForm
          draft={draft}
          onAdd={(name, dataType) => {
            dispatch({
              type: "column_added",
              columnId: uuid<CrosswalkColumn.Id>(),
              name,
              dataType,
            });
            setIsOpen(false);
          }}
        />
      </Popover.Dropdown>
    </Popover>
  );
}
