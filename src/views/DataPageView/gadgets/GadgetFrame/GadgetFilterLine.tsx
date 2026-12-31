import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { describeAppliedValues } from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import { FollowedValues } from "./FollowedValues";
import { OwnFilterLine } from "./OwnFilterLine";
import { ScopeFilterLines } from "./ScopeFilterLines";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { OwnFilterChips } from "./OwnFilterChips";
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
    "addedFilterId" | "onAddedClose" | "saidChoices"
  > & {
    /** The block as it is now, which its chips and buttons change. */
    currentBlock: GadgetFrameProps["block"];

    /** False until the numbers that `scope` narrows are on screen. */
    isShowingResult: boolean;
  };

/**
 * The values a number is filtered to. A chart names these in the line of its
 * period, and a map follows nothing.
 */
function _getNumberValues({
  block,
  isShowingResult,
  scope,
  i18n,
}: Pick<Props, "block" | "isShowingResult" | "scope"> &
  Pick<ReturnType<typeof useLingui>, "i18n">): string[] {
  if (block.kind !== "number" || !isShowingResult) {
    return [];
  }
  return describeAppliedValues({ applied: scope.applied, i18n }).map(
    ({ value }) => {
      return value;
    },
  );
}

/**
 * The lines between a block's title and its drawing: its own filters, and what
 * the page's filters did to it. `block` and `scope` are those of what is on
 * screen.
 */
export function GadgetFilterLine({
  block,
  currentBlock,
  scope,
  mode,
  filters = [],
  isShowingResult,
  onChange,
  onChangeFilter,
  ...ownProps
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const ownFilters = currentBlock.ownFilters ?? [];
  const values = _getNumberValues({ block, isShowingResult, scope, i18n });
  if (
    ownFilters.length === 0 &&
    scope.skipped.length === 0 &&
    values.length === 0
  ) {
    return null;
  }
  const isAuthor = mode === "edit";
  return (
    <Stack gap={4} mb="xxs" data-testid="filter-line">
      {ownFilters.length > 0 ? (
        <OwnFilterLine
          {...ownProps}
          {...{ ownFilters, isAuthor, onChange, onChangeFilter }}
        />
      ) : null}
      {values.length > 0 ? <FollowedValues values={values} /> : null}
      <ScopeFilterLines
        {...{ block, currentBlock, filters, isAuthor }}
        skipped={scope.skipped}
        onChange={onChange}
        onChangeFilter={onChangeFilter}
      />
    </Stack>
  );
}
