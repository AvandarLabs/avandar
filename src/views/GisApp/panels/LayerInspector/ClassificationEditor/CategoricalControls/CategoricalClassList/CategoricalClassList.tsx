import { Trans, useLingui } from "@lingui/react/macro";
import { Fieldset, Stack } from "@mantine/core";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/CategoricalClassList.module.css";
import { CategoryRow } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/CategoryRow";
import { OtherCategoryRow } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/OtherCategoryRow";
import type { CategoricalColor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  color: CategoricalColor;
  categoryCounts: ReadonlyArray<number | undefined>;
  otherCount: number | undefined;
  totalDistinctCount: number | undefined;
  onLayerChange: LayerChangeHandler;
};

/**
 * Editable list of categorical classes plus the Other fallback row, with
 * real counts and a truncation caption when distinct values exceed the cap.
 *
 * Rendered by `CategoricalControls`.
 */
export function CategoricalClassList({
  color,
  categoryCounts,
  otherCount,
  totalDistinctCount,
  onLayerChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const visibleCount = color.categories.length;
  const hasMore =
    totalDistinctCount !== undefined && totalDistinctCount > visibleCount;

  return (
    <Fieldset legend={t`Categories`} variant="unstyled">
      <Stack gap="xs">
        {color.categories.map((category, index) => {
          return (
            <CategoryRow
              key={`${category.value}-${index}`}
              category={category}
              index={index}
              count={categoryCounts[index]}
              swatchAriaLabel={t`${category.value} color`}
              inputAriaLabel={t`${category.value} label`}
              onLayerChange={onLayerChange}
            />
          );
        })}
        {hasMore ? (
          <p className={css.categoricalCaption}>
            <Trans>
              Showing top {visibleCount} of {totalDistinctCount} values.
              Remaining values are grouped as Other.
            </Trans>
          </p>
        ) : null}
        <OtherCategoryRow
          other={color.other}
          otherCount={otherCount}
          onLayerChange={onLayerChange}
        />
      </Stack>
    </Fieldset>
  );
}
