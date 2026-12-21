import { ColorPicker, Popover, TextInput, UnstyledButton } from "@mantine/core";
import { CategoricalPalettes } from "@/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalControls.module.css";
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
 * Rendered by `CategoricalClassList` for each category and for the Other row.
 */
export function CategoricalClassRow(props: Readonly<Props>): ReactNode {
  return (
    <div className={css.categoricalClassRow}>
      <Popover position="bottom-start" trapFocus>
        <Popover.Target>
          <UnstyledButton
            className={css.categoricalClassSwatch}
            aria-label={props.swatchAriaLabel}
            style={{ backgroundColor: props.color }}
          />
        </Popover.Target>
        <Popover.Dropdown p="xs">
          <ColorPicker
            format="hex"
            defaultValue={props.color}
            swatches={[...CategoricalPalettes.swatchColors]}
            swatchesPerRow={5}
            onChangeEnd={props.onColorChange}
          />
        </Popover.Dropdown>
      </Popover>
      <TextInput
        className={css.categoricalClassLabel}
        aria-label={props.inputAriaLabel}
        placeholder={props.placeholder}
        value={props.label}
        onChange={(event) => {
          props.onLabelChange(event.currentTarget.value);
        }}
      />
      {props.count !== undefined ? (
        <span className={css.categoricalClassCount}>
          {props.count.toLocaleString()}
        </span>
      ) : null}
    </div>
  );
}
