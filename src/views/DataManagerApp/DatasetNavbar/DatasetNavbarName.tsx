import { TruncatedText } from "@avandar/ui";
import css from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbar.module.css";
import type { ReactNode } from "react";

type Props = {
  name: string;
  /**
   * Replaces the full-name tooltip. An offline dataset uses this so hover
   * explains why the row cannot be opened.
   */
  tooltipLabel?: ReactNode;
};

/**
 * One item's name in `DatasetNavbar`. A name that does not fit the row ends
 * in an ellipsis, and hovering that name shows the rest.
 */
export function DatasetNavbarName({
  name,
  tooltipLabel,
}: Readonly<Props>): ReactNode {
  return (
    <TruncatedText
      className={css.datasetNavbarName}
      size="sm"
      tooltipLabel={tooltipLabel}
      tooltipProps={{ position: "right" }}
    >
      {name}
    </TruncatedText>
  );
}
