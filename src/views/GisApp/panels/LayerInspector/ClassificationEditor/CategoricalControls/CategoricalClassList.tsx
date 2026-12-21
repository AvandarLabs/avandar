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

type CategoryRowOptions = Readonly<{
  category: MapLayer.CategoryColor;
  index: number;
  count: number | undefined;
  swatchAriaLabel: string;
  inputAriaLabel: string;
  onLayerChange: LayerChangeHandler;
  onUserEdit?: () => void;
}>;

function _renderCategoryRow(options: CategoryRowOptions): ReactNode {
  const { category, index, count, onLayerChange, onUserEdit } = options;
  return (
    <CategoricalClassRow
      key={`${category.value}-${index}`}
      color={category.color}
      label={category.label}
      placeholder={category.value}
      swatchAriaLabel={options.swatchAriaLabel}
      inputAriaLabel={options.inputAriaLabel}
      count={count}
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
}

type OtherRowOptions = Readonly<{
  other: CategoricalColor["other"];
  otherCount: number | undefined;
  placeholder: string;
  swatchAriaLabel: string;
  inputAriaLabel: string;
  onLayerChange: LayerChangeHandler;
  onUserEdit?: () => void;
}>;

function _renderOtherRow(options: OtherRowOptions): ReactNode {
  const { other, otherCount, onLayerChange, onUserEdit } = options;
  const displayCount =
    otherCount !== undefined && otherCount > 0 ? otherCount : undefined;
  return (
    <CategoricalClassRow
      color={other.color}
      label={other.label}
      placeholder={options.placeholder}
      swatchAriaLabel={options.swatchAriaLabel}
      inputAriaLabel={options.inputAriaLabel}
      count={displayCount}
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
  );
}

/**
 * Editable list of categorical classes plus the Other fallback row, with
 * real counts and a truncation caption when distinct values exceed the cap.
 *
 * Rendered by `CategoricalControls`.
 */
export function CategoricalClassList(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const visibleCount = props.color.categories.length;
  const hasMore =
    props.totalDistinctCount !== undefined &&
    props.totalDistinctCount > visibleCount;

  return (
    <Fieldset legend={t`Categories`} variant="unstyled">
      <Stack gap="xs">
        {props.color.categories.map((category, index) => {
          return _renderCategoryRow({
            category,
            index,
            count: props.categoryCounts[index],
            swatchAriaLabel: t`${category.value} color`,
            inputAriaLabel: t`${category.value} label`,
            onLayerChange: props.onLayerChange,
            onUserEdit: props.onUserEdit,
          });
        })}
        {hasMore ? (
          <p className={css.categoricalCaption}>
            <Trans>
              Showing top {visibleCount} of {props.totalDistinctCount} values.
              Remaining values are grouped as Other.
            </Trans>
          </p>
        ) : null}
        {_renderOtherRow({
          other: props.color.other,
          otherCount: props.otherCount,
          placeholder: t`Other`,
          swatchAriaLabel: t`Other color`,
          inputAriaLabel: t`Other label`,
          onLayerChange: props.onLayerChange,
          onUserEdit: props.onUserEdit,
        })}
      </Stack>
    </Fieldset>
  );
}
