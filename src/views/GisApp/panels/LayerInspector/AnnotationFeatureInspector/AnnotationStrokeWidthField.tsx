import { isNumber } from "@avandar/utils";
import { NumberInput } from "@mantine/core";
import { match } from "ts-pattern";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ReactNode } from "react";

type Props = {
  feature: Exclude<AvaMapConfig.AnnotationFeature, { kind: "text" }>;
  onFeatureChange: (feature: AvaMapConfig.AnnotationFeature) => void;
  label: string;
};

function _withStrokeWidth({
  feature,
  widthPx,
}: Readonly<{
  feature: AvaMapConfig.AnnotationFeature;
  widthPx: number;
}>): AvaMapConfig.AnnotationFeature {
  return match(feature)
    .with({ kind: "text" }, (textFeature) => {
      return textFeature;
    })
    .with({ kind: "area" }, (areaFeature) => {
      return { ...areaFeature, stroke: { ...areaFeature.stroke, widthPx } };
    })
    .with({ kind: "arrow" }, { kind: "freehand" }, (lineFeature) => {
      return { ...lineFeature, strokeWidthPx: widthPx };
    })
    .exhaustive();
}

/** Numeric input for an annotation feature's stroke or outline width. */
export function AnnotationStrokeWidthField({
  feature,
  onFeatureChange,
  label,
}: Readonly<Props>): ReactNode {
  const value =
    feature.kind === "area" ? feature.stroke.widthPx : feature.strokeWidthPx;
  return (
    <NumberInput
      label={label}
      min={0}
      max={12}
      step={0.5}
      suffix=" px"
      value={value}
      onChange={(nextValue) => {
        if (!isNumber(nextValue)) {
          return;
        }
        onFeatureChange(_withStrokeWidth({ feature, widthPx: nextValue }));
      }}
    />
  );
}
