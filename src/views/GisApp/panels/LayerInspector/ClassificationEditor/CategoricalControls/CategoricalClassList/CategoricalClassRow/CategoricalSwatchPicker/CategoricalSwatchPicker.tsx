import { ColorPicker, Popover, UnstyledButton } from "@mantine/core";
import { CategoricalPalettes } from "@/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/CategoricalClassRow/CategoricalSwatchPicker/CategoricalSwatchPicker.module.css";
import type { ReactNode } from "react";

type Props = {
  color: string;
  ariaLabel: string;
  onColorChange: (color: string) => void;
};

/**
 * The swatch button of a `CategoricalClassRow`, which opens a qualitative
 * color picker.
 */
export function CategoricalSwatchPicker({
  color,
  ariaLabel,
  onColorChange,
}: Readonly<Props>): ReactNode {
  return (
    <Popover position="bottom-start" trapFocus>
      <Popover.Target>
        <UnstyledButton
          className={css.categoricalClassSwatch}
          aria-label={ariaLabel}
          style={{ backgroundColor: color }}
        />
      </Popover.Target>
      <Popover.Dropdown p="xs">
        <ColorPicker
          format="hex"
          defaultValue={color}
          swatches={[...CategoricalPalettes.swatchColors]}
          swatchesPerRow={5}
          onChangeEnd={onColorChange}
        />
      </Popover.Dropdown>
    </Popover>
  );
}
