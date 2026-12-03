import { IconChevronDown } from "@tabler/icons-react";
import { clsx } from "clsx";
import css from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresHeaderAction/AccordionChevron/AccordionChevron.module.css";

type Props = {
  size: number;
  isExpanded: boolean;
};

/**
 * Rotating disclosure chevron shared by `PostgresHeaderAction` and
 * `SavedDatabasePickerAction`.
 */
export function AccordionChevron({
  size,
  isExpanded,
}: Readonly<Props>): JSX.Element {
  return (
    <IconChevronDown
      size={size}
      stroke={1.75}
      aria-hidden
      className={clsx(
        css.accordionChevron,
        isExpanded && css.accordionChevronOpen,
      )}
    />
  );
}
