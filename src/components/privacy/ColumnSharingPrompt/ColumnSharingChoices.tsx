import { useLingui } from "@lingui/react/macro";
import { Checkbox, Stack } from "@mantine/core";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";

type Props = {
  lists: readonly ColumnLabelList[];
  tickedNames: string[];
  onChange: (columnNames: string[]) => void;
};

/**
 * One checkbox per column, with every value that would be sent below its
 * name. Part of `ColumnSharingPrompt`.
 */
export function ColumnSharingChoices({
  lists,
  tickedNames,
  onChange,
}: Readonly<Props>): React.ReactNode {
  const { t } = useLingui();
  return (
    <Checkbox.Group
      aria-label={t`Columns to share`}
      value={tickedNames}
      onChange={onChange}
    >
      <Stack gap="sm">
        {lists.map(({ columnName, labels }) => {
          return (
            <Checkbox
              key={columnName}
              value={columnName}
              label={columnName}
              description={labels.join(", ")}
              dir="auto"
            />
          );
        })}
      </Stack>
    </Checkbox.Group>
  );
}
