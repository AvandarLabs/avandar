import { Trans, useLingui } from "@lingui/react/macro";
import { Fieldset, Stack } from "@mantine/core";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { CategoricalClassRow } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassRow";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalControls.module.css";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type CategoricalColor = Extract<MapLayer.Color, { type: "categorical" }>;

type Props = {
  color: CategoricalColor;
  categoryCounts: ReadonlyArray<number | undefined>;
  otherCount: number | undefined;
  totalDistinctCount: number | undefined;
  onLayerChange: LayerChangeHandler;
  onUserEdit?: () => void;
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
  onUserEdit,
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
            <CategoricalClassRow
              key={`${category.value}-${index}`}
              color={category.color}
              label={category.label}
              placeholder={category.value}
              swatchAriaLabel={t`${category.value} color`}
              inputAriaLabel={t`${category.value} label`}
              count={categoryCounts[index]}
              onColorChange={(nextColor) => {
                onUserEdit?.();
                onLayerChange((current) => {
                  return MapLayerUpdates.withCategoryColor({
                    layer: current,
                    categoryIndex: index,
                    color: nextColor,
                  });
                });
              }}
              onLabelChange={(nextLabel) => {
                onUserEdit?.();
                onLayerChange((current) => {
                  return MapLayerUpdates.withCategoryLabel({
                    layer: current,
                    categoryIndex: index,
                    label: nextLabel,
                  });
                });
              }}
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
        <CategoricalClassRow
          color={color.other.color}
          label={color.other.label}
          placeholder={t`Other`}
          swatchAriaLabel={t`Other color`}
          inputAriaLabel={t`Other label`}
          count={otherCount !== undefined && otherCount > 0 ? otherCount : undefined}
          onColorChange={(nextColor) => {
            onUserEdit?.();
            onLayerChange((current) => {
              return MapLayerUpdates.withCategoryOtherColor({
                layer: current,
                color: nextColor,
              });
            });
          }}
          onLabelChange={(nextLabel) => {
            onUserEdit?.();
            onLayerChange((current) => {
              return MapLayerUpdates.withCategoryOtherLabel({
                layer: current,
                label: nextLabel,
              });
            });
          }}
        />
      </Stack>
    </Fieldset>
  );
}
