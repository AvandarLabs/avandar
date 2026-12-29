import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DESTINATION } from "./SourceMerge.constants";
import { useMergePanelFit } from "./useMergePanelFit";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { ReactNode } from "react";

type Props = {
  destination: SourceMergeInput["destination"];
  x: number;
};

const DESTINATION_LABEL_FIT = {
  slotId: "destination.label",
  fieldPath: ["destination", "label"],
  classicReference: { fontId: "arial", fontSize: 25, width: 194 },
} as const;
const DESTINATION_DETAIL_FIT = {
  slotId: "destination.detail",
  fieldPath: ["destination", "detail"],
  classicReference: { fontId: "arial", fontSize: 16, width: 194 },
} as const;

/**
 * Fits the two destination labels to the Destination panel. The card fades
 * in place on its contact frame, so its labels are measured where they
 * paint, with no entrance rise.
 */
export function DestinationLabels({
  destination,
  x,
}: Readonly<Props>): ReactNode {
  const center = x + DESTINATION.width / 2;
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const panelFit = useMergePanelFit({
    x,
    y: DESTINATION.y,
    width: DESTINATION.width,
    height: DESTINATION.height,
    strokeWidth: scales.stroke(panel.strokeWidth),
  });
  return (
    <>
      <Text
        role="title"
        x={center}
        y={305}
        anchor="middle"
        fit={{ ...DESTINATION_LABEL_FIT, ...panelFit }}
      >
        {destination.label}
      </Text>
      <Text
        role="secondary"
        x={center}
        y={336}
        anchor="middle"
        fit={{ ...DESTINATION_DETAIL_FIT, ...panelFit }}
      >
        {destination.detail}
      </Text>
    </>
  );
}
