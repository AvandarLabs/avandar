import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../primitives/StockRect";
import { getReleasePage } from "./getReleasePage";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  frame: number;
  accent: string;
  artifactX: number;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  accent: Readonly<ParentProps>["accent"];
  artifactX: Readonly<ParentProps>["artifactX"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

function _getHeaderFits({
  container,
  unsupportedGeometry,
}: Readonly<{
  container: ReturnType<typeof getReleasePage>["container"];
  unsupportedGeometry: "rough-pill" | undefined;
}>): Parameters<typeof LabelSlots>[0]["fits"] {
  return [
    {
      slotId: "artifact.label",
      fieldPath: ["artifact", "label"],
      container,
      unsupportedGeometry,
    },
    {
      slotId: "labels.limitations",
      fieldPath: ["labels", "limitations"],
      container,
      unsupportedGeometry,
    },
  ];
}

/** Renders the release artifact surface in authored paint order. */
export function ReleaseArtifactSurface(options: Readonly<Props>): ReactNode {
  const { rect, radius, strokeWidth, container } = getReleasePage(options);
  const unsupportedGeometry = options.tokens.sketch.box.roughness
    ? "rough-pill"
    : undefined;
  return (
    <>
      <StockRect
        data-release-artifact={options.input.artifact.kind}
        {...rect}
        rx={radius}
        stroke={options.accent}
        strokeWidth={strokeWidth}
        fill={options.tokens.color.surface}
      />
      <LabelSlots
        fits={_getHeaderFits({ container, unsupportedGeometry })}
        labels={[
          [
            options.input.artifact.label,
            options.artifactX + 20,
            116,
            260,
            12,
            3,
          ],
          [
            options.input.labels.limitations,
            options.artifactX + 20,
            164,
            260,
            12,
            3,
          ],
        ]}
      />
    </>
  );
}
