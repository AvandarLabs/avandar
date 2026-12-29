import { useLingui } from "@lingui/react/macro";
import { ColorInput, TextInput } from "@mantine/core";
import { AnnotationAreaOpacityField } from "@/views/GisApp/panels/LayerInspector/AnnotationFeatureInspector/AnnotationAreaOpacityField";
import { AnnotationStrokeWidthField } from "@/views/GisApp/panels/LayerInspector/AnnotationFeatureInspector/AnnotationStrokeWidthField";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ReactNode } from "react";

type Props = {
  feature: AvaMapConfig.AnnotationFeature;
  onFeatureChange: (feature: AvaMapConfig.AnnotationFeature) => void;
};

function _withColor({
  feature,
  color,
}: Readonly<{
  feature: AvaMapConfig.AnnotationFeature;
  color: string;
}>): AvaMapConfig.AnnotationFeature {
  if (feature.kind === "area") {
    return { ...feature, color, stroke: { ...feature.stroke, color } };
  }
  return { ...feature, color };
}

/** Kind-specific style and text controls for one annotation feature. */
export function AnnotationFeatureFields({
  feature,
  onFeatureChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <>
      {feature.kind === "text" ? (
        <TextInput
          key={feature.id}
          label={t`Annotation text`}
          value={feature.text}
          onChange={(event) => {
            onFeatureChange({ ...feature, text: event.currentTarget.value });
          }}
        />
      ) : null}
      <ColorInput
        label={t`Color`}
        format="hex"
        value={feature.color}
        onChange={(color) => {
          onFeatureChange(_withColor({ feature, color }));
        }}
      />
      {feature.kind === "area" ? (
        <AnnotationAreaOpacityField
          feature={feature}
          onFeatureChange={onFeatureChange}
          opacityLabel={t`Opacity`}
        />
      ) : null}
      {feature.kind === "text" ? null : (
        <AnnotationStrokeWidthField
          feature={feature}
          onFeatureChange={onFeatureChange}
          label={t`Outline width`}
        />
      )}
    </>
  );
}
