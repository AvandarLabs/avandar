import { TruncatedText } from "@avandar/ui";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingList/DataCatalogListingList.module.css";
import type { ReactNode } from "react";

type Props = {
  name: string;
  isSelected: boolean;
};

/**
 * One line of a listing's name. A name that does not fit ends in an ellipsis,
 * and hovering that name shows the rest, so every row stays the same height.
 */
export function DataCatalogListingName({ name, isSelected }: Props): ReactNode {
  return (
    <TruncatedText
      className={css.dataCatalogListingListName}
      size="sm"
      fw={isSelected ? 600 : 500}
      tooltipProps={{ position: "top-start" }}
    >
      {name}
    </TruncatedText>
  );
}
