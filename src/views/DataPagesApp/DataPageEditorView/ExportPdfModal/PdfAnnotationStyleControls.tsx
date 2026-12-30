import { Trans, useLingui } from "@lingui/react/macro";
import { ColorInput, Slider, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

const ANNOTATION_SWATCHES = [
  "#1e3a8a",
  "#dc2626",
  "#16a34a",
  "#f59e0b",
  "#0ea5e9",
  "#000000",
];

type Props = {
  color: string;
  roughness: number;
  strokeWidth: number;
  onColorChange: (color: string) => void;
  onRoughnessChange: (roughness: number) => void;
  onStrokeWidthChange: (strokeWidth: number) => void;
};

const ROUGHNESS_SLIDER_PROPS = {
  size: "xs" as const,
  min: 0,
  max: 4,
  step: 0.1,
};

const STROKE_SLIDER_PROPS = {
  size: "xs" as const,
  min: 1,
  max: 8,
  step: 1,
};

const COLOR_INPUT_PROPS = {
  w: 140,
  size: "xs" as const,
  withEyeDropper: false,
  format: "hex" as const,
  swatches: ANNOTATION_SWATCHES,
};

/** Renders roughness, stroke width, and color controls for PDF annotations. */
export function PdfAnnotationStyleControls(props: Readonly<Props>): ReactNode {
  const { strokeWidth } = props;
  const { t } = useLingui();
  return (
    <>
      <Stack gap={2} miw={180}>
        <Text size="xs" c="dimmed">
          <Trans>Roughness ({props.roughness.toFixed(1)})</Trans>
        </Text>
        <Slider
          {...ROUGHNESS_SLIDER_PROPS}
          value={props.roughness}
          onChange={props.onRoughnessChange}
          marks={[
            { value: 0, label: t`Formal` },
            { value: 2, label: t`Sketch` },
            { value: 4, label: t`Loose` },
          ]}
        />
      </Stack>
      <Stack gap={2} miw={140}>
        <Text size="xs" c="dimmed">
          <Trans>Stroke ({strokeWidth}px)</Trans>
        </Text>
        <Slider
          {...STROKE_SLIDER_PROPS}
          value={strokeWidth}
          onChange={props.onStrokeWidthChange}
        />
      </Stack>
      <Stack gap={2}>
        <Text size="xs" c="dimmed">
          <Trans>Color</Trans>
        </Text>
        <ColorInput
          {...COLOR_INPUT_PROPS}
          value={props.color}
          onChange={props.onColorChange}
        />
      </Stack>
    </>
  );
}
