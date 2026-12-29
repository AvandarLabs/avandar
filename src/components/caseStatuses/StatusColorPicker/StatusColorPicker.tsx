import { useLingui } from "@lingui/react/macro";
import { Popover, UnstyledButton } from "@mantine/core";
import { useState } from "react";
import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import { StatusColorPalette } from "@/components/caseStatuses/StatusColorPicker/StatusColorPalette";
import css from "@/components/caseStatuses/StatusColorPicker/StatusColorPicker.module.css";
import { StatusDot } from "@/components/caseStatuses/StatusDot/StatusDot";
import { useStatusColorLabels } from "@/components/caseStatuses/useStatusColorLabels";
import type { ReactNode } from "react";

type Props = {
  /** The status's current color, a `#rrggbb` string. */
  color: string;

  /** The status's name, so the swatch says which status it colors. */
  statusName: string;

  /** Called with the palette hex the user picks. */
  onChange: (color: string) => void;
};

/**
 * A swatch button showing a status's color. It opens the eight-color status
 * palette, and picking a color closes it.
 *
 * A color outside the palette (stored by a future custom-color feature)
 * still shows on the swatch and is announced as "Custom".
 */
export function StatusColorPicker(props: Readonly<Props>): ReactNode {
  const { color, statusName, onChange } = props;
  const { t } = useLingui();
  const colorLabels = useStatusColorLabels();
  const [isOpen, setIsOpen] = useState(false);
  const colorKey = ConceptStatus.getColorKey(color);
  const colorName = colorKey === undefined ? t`Custom` : colorLabels[colorKey];

  return (
    <Popover
      opened={isOpen}
      onChange={setIsOpen}
      position="bottom-start"
      trapFocus
    >
      <Popover.Target>
        <UnstyledButton
          className={css.statusColorPickerSwatch}
          aria-label={t`${statusName} color: ${colorName}`}
          onClick={() => {
            setIsOpen((wasOpen) => {
              return !wasOpen;
            });
          }}
        >
          <StatusDot color={color} size="md" />
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown p="xs">
        <StatusColorPalette
          color={color}
          ariaLabel={t`Colors for ${statusName}`}
          colorLabels={colorLabels}
          onSelect={(hex) => {
            onChange(hex);
            setIsOpen(false);
          }}
        />
      </Popover.Dropdown>
    </Popover>
  );
}
