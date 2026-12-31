import { useLingui } from "@lingui/react/macro";
import { Combobox } from "@mantine/core";
import { useEffect, useRef } from "react";
import css from "@/views/DataPageView/editor/SlashMenu/SlashMenuOption/SlashMenuOption.module.css";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";
import type { ReactNode } from "react";

type Props = {
  /** The row's element id, which the page points assistive tools at. */
  id: string;
  item: InsertItem;
  isHighlighted: boolean;
};

/** One thing to add, in the slash menu's list. */
export function SlashMenuOption({ id, item, isHighlighted }: Props): ReactNode {
  const { i18n } = useLingui();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(
    function scrollHighlightedOptionIntoView() {
      // The page keeps focus, so the browser does not scroll to the highlight.
      if (isHighlighted) {
        ref.current?.scrollIntoView({ block: "nearest" });
      }
    },
    [isHighlighted],
  );
  const { label, description, typed, icon: Icon } = item;
  return (
    <Combobox.Option
      ref={ref}
      id={id}
      value={item.id}
      className={css.slashMenuOption}
      selected={isHighlighted}
      aria-selected={isHighlighted}
    >
      <Icon size={18} stroke={1.75} aria-hidden />
      <span>
        {i18n._(label)}
        {description ? (
          <span className={css.slashMenuOptionDescription}>
            {i18n._(description)}
          </span>
        ) : null}
      </span>
      {typed ? (
        <span className={css.slashMenuOptionTyped} aria-hidden>
          {typed}
        </span>
      ) : null}
    </Combobox.Option>
  );
}
