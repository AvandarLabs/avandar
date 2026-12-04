import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { NavLink } from "@mantine/core";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { ReactNode } from "react";

type Props = {
  draft: DataDictionary.Draft;
  list: DataDictionary.CodeListDraft;
  isSelected: boolean;
  onSelect: (codeListId: DataDictionaryCodeList.Id) => void;
};

/** One selectable code list entry rendered inside `CodeListNav`. */
export function CodeListNavItem({
  draft,
  list,
  isSelected,
  onSelect,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const valueCount = list.pairs.length;
  const entryCount = DataDictionary.getEntriesUsingCodeList(
    draft,
    list.id,
  ).length;

  return (
    <NavLink
      active={isSelected}
      label={list.name}
      description={t`${plural(valueCount, {
        one: "# value",
        other: "# values",
      })} · ${plural(entryCount, {
        one: "used by # entry",
        other: "used by # entries",
      })}`}
      onClick={() => {
        onSelect(list.id);
      }}
    />
  );
}
