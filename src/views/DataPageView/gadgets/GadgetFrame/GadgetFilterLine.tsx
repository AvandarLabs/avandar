import { useLingui } from "@lingui/react/macro";
import { Group, Stack, Text } from "@mantine/core";
import { IconFilter } from "@tabler/icons-react";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import {
  describeAppliedValues,
  formatValueList,
} from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import css from "./GadgetFrame.module.css";
import { OwnFilterChips } from "./OwnFilterChips";
import { SkippedFilterLines } from "./SkippedFilterLines";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ReactNode } from "react";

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
> & {
  /** The block as it is now, which its chips and buttons change. */
  currentBlock: GadgetFrameProps["block"];

  /** False until the numbers that `scope` narrows are on screen. */
  isShowingResult: boolean;
};

/** What a number follows, beside its numbers. */
function _FollowedValues({
  values,
}: Readonly<{ values: readonly string[] }>): ReactNode {
  const { i18n } = useLingui();
  return (
    <Group gap={6} wrap="nowrap" className={css.filterLine}>
      <IconFilter size={14} aria-hidden />
      <Text span inherit dir="auto">
        {formatValueList({ values, locale: i18n.locale })}
      </Text>
    </Group>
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
  data,
  mode,
  filters = [],
  choices,
  isShowingResult,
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
  return (
    <Stack gap={4} mb="xxs" data-testid="filter-line">
      {ownFilters.length > 0 ? (
        <OwnFilterChips
          filters={ownFilters}
          choices={choices ?? FilterChoices.fromDefaults(ownFilters)}
          data={data}
          onChoose={onChoose}
          editing={editing}
        />
      ) : null}
      {values.length > 0 ? <_FollowedValues values={values} /> : null}
      <SkippedFilterLines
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
