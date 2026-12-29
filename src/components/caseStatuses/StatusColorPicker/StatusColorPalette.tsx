import { UnstyledButton } from "@mantine/core";
import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import css from "@/components/caseStatuses/StatusColorPicker/StatusColorPicker.module.css";
import { StatusDot } from "@/components/caseStatuses/StatusDot/StatusDot";
import type { ReactNode } from "react";

type Props = {
  color: string;
  ariaLabel: string;
  colorLabels: Readonly<Record<ConceptStatus.ColorKey, string>>;
  onSelect: (hex: string) => void;
};

/** Renders the eight-swatch status color palette inside the picker popover. */
export function StatusColorPalette(props: Readonly<Props>): ReactNode {
  const activeHex = props.color.toLowerCase();

  return (
    <div
      role="group"
      aria-label={props.ariaLabel}
      className={css.statusColorPickerPalette}
    >
      {ConceptStatus.PALETTE.map((swatch) => {
        return (
          <UnstyledButton
            key={swatch.key}
            className={css.statusColorPickerSwatch}
            aria-label={props.colorLabels[swatch.key]}
            aria-pressed={swatch.hex === activeHex}
            onClick={() => {
              props.onSelect(swatch.hex);
            }}
          >
            <StatusDot color={swatch.hex} size="md" />
          </UnstyledButton>
        );
      })}
    </div>
  );
}
