import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Box, Button, VisuallyHidden } from "@mantine/core";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AddFilterButton } from "@/views/DataPageView/page/filters/AddFilterButton/AddFilterButton";
import css from "./FilterBar.module.css";
import { FilterChip } from "./FilterChip";
import { useAnnouncement } from "./useAnnouncement";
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

/** The chips to draw: every one, or those in use first within some lines. */
function _getShownFilters({
  filters,
  choices,
  maxLines,
  openId,
}: Pick<FilterBarProps, "filters" | "choices" | "maxLines"> & {
  /** A chip with its popover open is always among those shown. */
  openId: string | undefined;
}): {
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
  const shown = inUseFirst.slice(0, room - 1);
  const hiddenOpen = inUseFirst.slice(room - 1).find(({ id }) => {
    return id === openId;
  });
  if (hiddenOpen) {
    shown[shown.length - 1] = hiddenOpen;
  }
  return {
    shown,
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
  const { announcement, announceChoice, announceReset } = useAnnouncement({
    filters,
    choices,
    countUnfollowed,
  });
  const hasFilters = filters.length > 0;
  const { markRef, barRef, isStuck } = useStickyBar({ isEnabled: hasFilters });
  const canAdd = !!editing && editing.getSources().datasetIds.length > 0;
  if (!hasFilters && !canAdd) {
    return null;
  }
  const { shown, hiddenCount } = _getShownFilters({
    filters,
    choices,
    maxLines: isExpanded ? undefined : maxLines,
    openId,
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
                  announceChoice(filter, test);
                  onChoose(filter.id, test);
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
            onClick={(event) => {
              const bar = event.currentTarget.parentElement;
              const firstHidden = filters.find((filter) => {
                return !shown.includes(filter);
              });
              // The chips must be there before one of them can take focus.
              flushSync(() => {
                setIsExpanded(true);
              });
              bar
                ?.querySelector<HTMLElement>(
                  `[data-filter-chip="${firstHidden?.id}"]`,
                )
                ?.focus();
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
            onClick={(event) => {
              // This button goes away with what it resets.
              event.currentTarget.parentElement
                ?.querySelector<HTMLElement>("[data-filter-chip]")
                ?.focus();
              announceReset(reset.label);
              reset.onReset();
            }}
          >
            {reset.label === "clear" ? (
              <Trans>Clear filters</Trans>
            ) : (
              <Trans>Reset</Trans>
            )}
          </Button>
        ) : null}
        {hasFilters ? (
          <VisuallyHidden role="status">{announcement}</VisuallyHidden>
        ) : null}
      </Box>
    </>
  );
}
