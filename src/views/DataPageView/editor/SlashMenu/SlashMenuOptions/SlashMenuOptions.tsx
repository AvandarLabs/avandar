import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Combobox } from "@mantine/core";
import css from "@/views/DataPageView/editor/SlashMenu/SlashMenuOptions/SlashMenuOptions.module.css";
import { SlashMenuOption } from "@/views/DataPageView/editor/SlashMenu/SlashMenuOption/SlashMenuOption";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

type Props = {
  /** The list's element id, which the page points assistive tools at. */
  listId: string;
  items: readonly InsertItem[];
  query: string;
  highlightedId: string | undefined;
};

const GROUP_LABELS: Record<InsertItem["group"], MessageDescriptor> = {
  text: msg`Text`,
  data: msg`Data`,
  layout: msg`Layout`,
  media: msg`Pictures`,
};

function _groupInsertItems(
  items: readonly InsertItem[],
): Map<InsertItem["group"], InsertItem[]> {
  return items.reduce<Map<InsertItem["group"], InsertItem[]>>(
    (result, item) => {
      const group = result.get(item.group) ?? [];
      group.push(item);
      result.set(item.group, group);
      return result;
    },
    new Map(),
  );
}

/**
 * The list in `SlashMenu`. Each group has its name over it, until someone
 * searches: then the best match comes first, whatever its group.
 */
export function SlashMenuOptions({
  listId,
  items,
  query,
  highlightedId,
}: Props): ReactNode {
  const { i18n, t } = useLingui();
  const renderOption = (item: InsertItem) => {
    return (
      <SlashMenuOption
        key={item.id}
        id={`${listId}-${item.id}`}
        item={item}
        isHighlighted={item.id === highlightedId}
      />
    );
  };
  const groups = _groupInsertItems(items);
  return (
    <Combobox.Options
      id={listId}
      className={css.slashMenuOptions}
      aria-label={t`Add to the page`}
    >
      {items.length === 0 ? (
        <Combobox.Empty>
          <Trans>Nothing called "{query}"</Trans>
        </Combobox.Empty>
      ) : null}
      {query === ""
        ? [...groups].map(([group, groupItems]) => {
            return (
              <Combobox.Group key={group} label={i18n._(GROUP_LABELS[group])}>
                {groupItems.map(renderOption)}
              </Combobox.Group>
            );
          })
        : items.map(renderOption)}
    </Combobox.Options>
  );
}
