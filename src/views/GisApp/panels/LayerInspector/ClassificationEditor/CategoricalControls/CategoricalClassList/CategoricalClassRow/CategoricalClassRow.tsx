import { TextInput } from "@mantine/core";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/CategoricalClassRow/CategoricalClassRow.module.css";
import { CategoricalSwatchPicker } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/CategoricalClassRow/CategoricalSwatchPicker/CategoricalSwatchPicker";
import type { ReactNode } from "react";

type Props = {
  color: string;
  label: string;
  placeholder: string;
  swatchAriaLabel: string;
  inputAriaLabel: string;
  count?: number;
  onColorChange: (color: string) => void;
  onLabelChange: (label: string) => void;
};

/**
 * One categorical class row: a swatch button opening a qualitative color
 * picker, a legend-label text input, and an optional right-aligned count.
 *
 * Rendered by `CategoryRow` and `OtherCategoryRow`.
 */
export function CategoricalClassRow({
  color,
  label,
  placeholder,
  swatchAriaLabel,
  inputAriaLabel,
  count,
  onColorChange,
  onLabelChange,
}: Readonly<Props>): ReactNode {
  return (
    <div className={css.categoricalClassRow}>
      <CategoricalSwatchPicker
        color={color}
        ariaLabel={swatchAriaLabel}
        onColorChange={onColorChange}
      />
      <TextInput
        className={css.categoricalClassLabel}
        aria-label={inputAriaLabel}
        placeholder={placeholder}
        value={label}
        onChange={(event) => {
          onLabelChange(event.currentTarget.value);
        }}
      />
      {count !== undefined ? (
        <span className={css.categoricalClassCount}>
          {count.toLocaleString()}
        </span>
      ) : null}
    </div>
  );
}
