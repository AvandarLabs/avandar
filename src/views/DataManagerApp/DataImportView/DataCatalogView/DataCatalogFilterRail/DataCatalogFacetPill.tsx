import { useLingui } from "@lingui/react/macro";
import { Pill } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFilterRail.module.css";
import type { ReactNode } from "react";

type Props = {
  pillLabel: string;
  disabled: boolean | undefined;
  onRemove: (() => void) | undefined;
};

/** One chosen facet value rendered as an individually removable pill. */
export function DataCatalogFacetPill({
  pillLabel,
  disabled,
  onRemove,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Pill
      radius="sm"
      withRemoveButton
      disabled={disabled}
      onRemove={onRemove}
      // Pill hides its remove button from assistive tech and the tab order,
      // leaning on Backspace inside the field. A filter with many pills needs
      // each one removable on its own.
      removeButtonProps={{
        "aria-label": t`Remove ${pillLabel}`,
        "aria-hidden": false,
        tabIndex: 0,
      }}
      className={css.dataCatalogFilterRailChip}
      title={pillLabel}
    >
      {/*
       * A name takes its own direction, so an English publisher in an Arabic
       * interface truncates at its end rather than its start.
       */}
      <span dir="auto" className={css.dataCatalogFilterRailChipLabel}>
        {pillLabel}
      </span>
    </Pill>
  );
}
