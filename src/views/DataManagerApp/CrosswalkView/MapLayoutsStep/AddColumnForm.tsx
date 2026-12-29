import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, TextInput } from "@mantine/core";
import { useState } from "react";
import { ColumnTypeSelect } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ColumnTypeSelect";
import { getColumnNameProblem } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/getColumnNameProblem/getColumnNameProblem";
import { useColumnNameError } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useColumnNameError";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  onAdd: (name: string, dataType: AvaDataType.T) => void;
};

/** Form inside AddColumnButton popover for adding a new combined column. */
export function AddColumnForm(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const toError = useColumnNameError();
  const [name, setName] = useState("");
  const [dataType, setDataType] = useState<AvaDataType.T>("varchar");
  const [hasTriedToAdd, setHasTriedToAdd] = useState(false);
  const problem = getColumnNameProblem({ name, draft: props.draft });
  const isShowingProblem = hasTriedToAdd || name.trim() !== "";
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setHasTriedToAdd(true);
        if (problem === undefined) {
          props.onAdd(name.trim(), dataType);
        }
      }}
    >
      <Stack gap="sm" w={260}>
        <TextInput
          size="xs"
          label={t`Column name`}
          data-autofocus
          value={name}
          error={isShowingProblem ? toError(problem, name) : undefined}
          onChange={(event) => {
            setName(event.currentTarget.value);
          }}
        />
        <ColumnTypeSelect value={dataType} onChange={setDataType} />
        <Group justify="flex-end">
          <Button type="submit" size="xs">
            <Trans>Add column</Trans>
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
