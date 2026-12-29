import { useLingui } from "@lingui/react/macro";
import { Combobox } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  label: string;
  onClear: () => void;
};

/** Clear button shown instead of the chevron once facet values are chosen. */
export function DataCatalogFacetClearButton({
  label,
  onClear,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Combobox.ClearButton
      // Hidden and untabbable by default, like the pills' buttons.
      aria-hidden={false}
      tabIndex={0}
      aria-label={t`Clear ${label}`}
      onClear={onClear}
    />
  );
}
