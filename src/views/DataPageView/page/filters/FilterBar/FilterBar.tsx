import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Box, Button, VisuallyHidden } from "@mantine/core";
import { useRef, useState } from "react";
import { AddFilterButton } from "@/views/DataPageView/page/filters/AddFilterButton/AddFilterButton";
import { describeFilterTest } from "@/views/DataPageView/page/filters/describeFilterTest/describeFilterTest";
import css from "./FilterBar.module.css";
import { FilterChip } from "./FilterChip";
import { useStickyBar } from "./useStickyBar";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

/** How many chips fit on one line when the bar may show only some lines. */
const CHIPS_PER_LINE = 2;

type FilterBarProps = Readonly<{
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
  data: GadgetDataSource;
  /** Absent on a page that cannot be edited: the chips only say what is chosen. */
  onChoose?: (filterId: string, test: FilterTest | undefined) => void;
  /** Shown when some choice can be undone. "Clear filters" or "Reset". */
  reset?: { label: "clear" | "reset"; onReset: () => void };
  /** Author only. Absent in the reader. */
  editing?: {
    onAdd: (filter: DataPageDocument.Filter) => void;
    onChange: (filter: DataPageDocument.Filter) => void;
    onRemove: (filterId: string) => void;
    /** Lists a dataset once for each block that reads it. */
    getSources: () => GadgetSources;
  };
  /** Two on a phone. The rest sits behind "3 more". Absent: all lines. */
  maxLines?: 2;
  /** How many blocks could not follow one filter, for the announcement. */
  countUnfollowed: (choices: FilterChoices, filterId: string) => number;
}>;

/** What is said aloud after a choice: once, however many blocks there are. */
function useAnnouncement({
  choices,
  countUnfollowed,
}: Pick<FilterBarProps, "choices" | "countUnfollowed">) {
  const { t, i18n } = useLingui();
  const [announcement, setAnnouncement] = useState("");
  const announce = (
    filter: Readonly<DataPageDocument.Filter>,
    test: FilterTest | undefined,
  ) => {
    const { [filter.id]: _previous, ...others } = choices;
    const next = test ? { ...others, [filter.id]: test } : others;
    const count = test ? countUnfollowed(next, filter.id) : 0;
    const { label } = filter;
    const value = describeFilterTest({ test, i18n });
    const chosen = t`${label} is ${value}.`;
    const unfollowed =
      count > 0
        ? plural(count, {
            one: "# block did not change.",
            other: "# blocks did not change.",
          })
        : "";
    setAnnouncement([chosen, unfollowed].filter(Boolean).join(" "));
  };
  return { announcement, announce };
}

/** The chips to draw: every one, or those in use first within some lines. */
function _getShownFilters({
  filters,
  choices,
  maxLines,
}: Pick<FilterBarProps, "filters" | "choices" | "maxLines">): {
  shown: readonly DataPageDocument.Filter[];
  hiddenCount: number;
} {
  const room = maxLines ? maxLines * CHIPS_PER_LINE : filters.length;
  if (filters.length <= room) {
    return { shown: filters, hiddenCount: 0 };
  }
  const inUseFirst = filters.toSorted((first, second) => {
    return Number(!choices[first.id]) - Number(!choices[second.id]);
  });
  // The last place goes to the button that opens the rest.
  return {
    shown: inUseFirst.slice(0, room - 1),
    hiddenCount: filters.length - room + 1,
  };
}

/**
 * The filters under a page's title, which stay in sight while it scrolls. The
 * editor and published pages both use it.
 */
export function FilterBar({
  filters,
  choices,
  data,
  onChoose,
  reset,
  editing,
  maxLines,
  countUnfollowed,
}: FilterBarProps): ReactNode {
  const { t } = useLingui();
  const [openId, setOpenId] = useState<string>();
  const [isExpanded, setIsExpanded] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const { announcement, announce } = useAnnouncement({
    choices,
    countUnfollowed,
  });
  const { markRef, barRef, isStuck } = useStickyBar();
  const hasFilters = filters.length > 0;
  const canAdd = !!editing && editing.getSources().datasetIds.length > 0;
  if (!hasFilters && !canAdd) {
    return null;
  }
  const { shown, hiddenCount } = _getShownFilters({
    filters,
    choices,
    maxLines: isExpanded ? undefined : maxLines,
  });
  const hiddenLabel = plural(hiddenCount, { other: "# more" });

  return (
    <>
      <div ref={markRef} className={css.mark} />
      <Box
        ref={barRef}
        className={css.bar}
        role={hasFilters ? "group" : undefined}
        aria-label={hasFilters ? t`Page filters` : undefined}
        data-sticky={hasFilters || undefined}
        data-stuck={(hasFilters && isStuck) || undefined}
        data-limited={(!!maxLines && !isExpanded) || undefined}
      >
        {shown.map((filter) => {
          return (
            <FilterChip
              key={filter.id}
              filter={filter}
              test={choices[filter.id]}
              data={data}
              isOpen={openId === filter.id}
              onOpenChange={(isOpen) => {
                setOpenId((current) => {
                  return isOpen
                    ? filter.id
                    : current === filter.id
                      ? undefined
                      : current;
                });
              }}
              onChoose={
                onChoose &&
                ((test) => {
                  onChoose(filter.id, test);
                  announce(filter, test);
                })
              }
              editing={
                editing && {
                  onChange: editing.onChange,
                  onRemove: () => {
                    setOpenId(undefined);
                    editing.onRemove(filter.id);
                    addButton.current?.focus();
                  },
                }
              }
            />
          );
        })}
        {hiddenCount > 0 ? (
          <Button
            variant="default"
            size="sm"
            onClick={() => {
              setIsExpanded(true);
            }}
          >
            {hiddenLabel}
          </Button>
        ) : null}
        {canAdd ? (
          <AddFilterButton
            ref={addButton}
            data={data}
            getSources={editing.getSources}
            onAdd={(filter) => {
              editing.onAdd(filter);
              setOpenId(filter.id);
            }}
          />
        ) : null}
        {reset ? (
          <Button
            variant="subtle"
            color="neutral"
            size="sm"
            onClick={reset.onReset}
          >
            {reset.label === "clear" ? t`Clear filters` : t`Reset`}
          </Button>
        ) : null}
        {hasFilters ? (
          <VisuallyHidden role="status">{announcement}</VisuallyHidden>
        ) : null}
      </Box>
    </>
  );
}
