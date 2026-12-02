import { useLingui } from "@lingui/react/macro";
import { ColorInput, Group, TextInput } from "@mantine/core";
import { CHART_COLOR_SWATCHES } from "@/lib/ui/viz/ChartConstants";
import type { ReactNode } from "react";

type Props = {
  label: string | undefined;
  color: string | undefined;
  inputClassName: string | undefined;
  onLabelChange: (nextLabel: string | undefined) => void;
  onColorChange: (nextColor: string | undefined) => void;
};

/** Label and color input row shared by scatter and bubble series cards. */
export function SeriesLabelColorRow({
  label,
  color,
  inputClassName,
  onLabelChange,
  onColorChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Group gap="xs">
      <TextInput
        label={t`Series label`}
        value={label ?? ""}
        placeholder={t`Defaults to "Y vs X"`}
        onChange={(event) => {
          const labelText = event.currentTarget.value;
          onLabelChange(labelText === "" ? undefined : labelText);
        }}
        className={inputClassName}
      />
      <ColorInput
        label={t`Color`}
        value={color ?? ""}
        swatches={[...CHART_COLOR_SWATCHES]}
        withEyeDropper={false}
        format="hex"
        onChange={(nextColor) => {
          onColorChange(nextColor === "" ? undefined : nextColor);
        }}
        className={inputClassName}
      />
    </Group>
  );
}
