import { Badge } from "@mantine/core";
import css from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntriesTab/DictionaryEntriesTab.module.css";
import type { ReactNode } from "react";

type Props = {
  columnNames: readonly string[];
};

/** Alias badges rendered in the column-names cell of `DictionaryEntryRow`. */
export function DictionaryEntryAliasesCell({
  columnNames,
}: Readonly<Props>): ReactNode {
  return columnNames.map((name) => {
    return (
      <Badge
        key={name}
        variant="outline"
        color="neutral"
        size="sm"
        radius="xs"
        tt="none"
        className={css.dictionaryEntriesTabAlias}
      >
        {name}
      </Badge>
    );
  });
}
