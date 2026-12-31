import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { describeAppliedValues } from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import { FollowedValues } from "./FollowedValues";
import { OwnFilterChips } from "./OwnFilterChips";
import { SkippedFilterLines } from "./SkippedFilterLines";
import { UnlinkedFilterLines } from "./UnlinkedFilterLines";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  GadgetFrameProps,
  | "block"
  | "scope"
  | "data"
  | "mode"
  | "filters"
  | "choices"
  | "onChange"
  | "onChoose"
  | "onChangeFilter"
> &
  Pick<
    ComponentProps<typeof OwnFilterChips>,
    "addedFilterId" | "onAddedClose"
  > & {
    /** The block as it is now, which its chips and buttons change. */
    currentBlock: GadgetFrameProps["block"];

    /** False until the numbers that `scope` narrows are on screen. */
    isShowingResult: boolean;
  };

/**
 * The lines between a block's title and its drawing: its own filters, and what
 * the page's filters did to it. `block` and `scope` are those of what is on
 * screen.
 */
export function GadgetFilterLine({
  block,
  currentBlock,
  scope,
  data,
  mode,
  filters = [],
  choices,
  isShowingResult,
  addedFilterId,
  onAddedClose,
  onChange,
  onChoose,
  onChangeFilter,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const ownFilters = currentBlock.ownFilters ?? [];
  // A chart names these in the line of its period, and a map follows nothing.
  const values =
    block.kind === "number" && isShowingResult
      ? describeAppliedValues({ applied: scope.applied, i18n }).map(
          ({ value }) => {
            return value;
          },
        )
      : [];
  if (
    ownFilters.length === 0 &&
    scope.skipped.length === 0 &&
    values.length === 0
  ) {
    return null;
  }
  const isAuthor = mode === "edit";
  const editing =
    isAuthor && onChange && onChangeFilter
      ? {
          onChange: onChangeFilter,
          onRemove: (filterId: string) => {
            const rest = ownFilters.filter(({ id }) => {
              return id !== filterId;
            });
            onChange({ ownFilters: rest.length > 0 ? rest : undefined });
          },
        }
      : undefined;
  const Lines =
    isAuthor &&
    scope.skipped.some(({ reason }) => {
      return reason === "not_linked";
    })
      ? UnlinkedFilterLines
      : SkippedFilterLines;
  return (
    <Stack gap={4} mb="xxs" data-testid="filter-line">
      {ownFilters.length > 0 ? (
        <OwnFilterChips
          filters={ownFilters}
          choices={choices ?? FilterChoices.fromDefaults(ownFilters)}
          data={data}
          addedFilterId={addedFilterId}
          onAddedClose={onAddedClose}
          onChoose={onChoose}
          editing={editing}
        />
      ) : null}
      {values.length > 0 ? <FollowedValues values={values} /> : null}
      <Lines
        block={block}
        currentBlock={currentBlock}
        skipped={scope.skipped}
        filters={filters}
        isAuthor={isAuthor}
        onChange={onChange}
        onChangeFilter={onChangeFilter}
      />
    </Stack>
  );
}
