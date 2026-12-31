import { Trans } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { FilterModeChoice } from "./FilterModeChoice";
import { FilterNameInput } from "./FilterNameInput";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = {
  filter: DataPageDocument.Filter;
  onChange: (filter: DataPageDocument.Filter) => void;
  onRemove: () => void;
};

/** A filter's name, what people can choose with it, and removing it. */
export function FilterSettings({
  filter,
  onChange,
  onRemove,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="sm">
      <FilterNameInput filter={filter} onChange={onChange} />
      <FilterModeChoice filter={filter} onChange={onChange} />
      <Button variant="subtle" color="danger" size="sm" onClick={onRemove}>
        <Trans>Remove filter</Trans>
      </Button>
    </Stack>
  );
}
