import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { getStrokeInsetFromPaint } from "../../../textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CENTER } from "../RadialNetwork.constants";
import { RadialText } from "../RadialText";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { HubLabelsData } from "./RadialHub.types";
import type { ReactNode } from "react";

type Props = HubLabelsData;

const HUB_CLASSIC_REFERENCE = {
  label: { fontId: "arial", fontSize: 25, width: 116 },
  detail: { fontId: "arial", fontSize: 12, width: 116 },
} as const;

function useHubLabelFit({
  style,
  shapes,
  accent,
}: Readonly<Props>): (field: "label" | "detail") => TextFitHint {
  const { text, sketch } = GraphicThemeHooks.useGraphicTokens();
  const radius = style.hubRadius;
  // The rim strokes in the accent (RadialHub).
  const container = {
    left: CENTER.x - radius,
    top: CENTER.y - radius,
    width: radius * 2,
    height: radius * 2,
    radius,
    stroke: getStrokeInsetFromPaint({
      inset: shapes.stroke(style.hubStrokeWidth) / 2,
      opacity: style.hubStrokeAlpha,
      color: accent,
    }),
  };
  return (field) => {
    const role = text.graphic[field === "label" ? "title" : "detail"];
    const isCurated = VIDEO_FONT_REGISTRY[role.fontId].source === "curated";
    return {
      slotId: `hub.${field}`,
      fieldPath: ["hub", field],
      classicReference: HUB_CLASSIC_REFERENCE[field],
      container: isCurated ? container : undefined,
      unsupportedGeometry: sketch.shape.roughness ? "rough-shape" : undefined,
    };
  };
}

/** Renders the hub labels layer for RadialHub. */
export function HubLabels(options: Readonly<Props>): ReactNode {
  const getFit = useHubLabelFit(options);
  return (
    <>
      <circle
        cx={CENTER.x}
        cy={CENTER.y}
        r={options.style.hubGlowRadius}
        fill={options.accent}
        fillOpacity={options.shapes.wash(options.style.hubGlowAlpha)}
      />
      <RadialText
        frame={options.frame}
        role="title"
        x={CENTER.x}
        y={CENTER.y + options.style.hubLabelOffset}
        anchor="middle"
        fit={getFit("label")}
      >
        {options.input.hub.label}
      </RadialText>
      <RadialText
        frame={options.frame}
        role="detail"
        x={CENTER.x}
        y={CENTER.y + options.style.hubDetailOffset}
        anchor="middle"
        fit={getFit("detail")}
      >
        {options.input.hub.detail}
      </RadialText>
    </>
  );
}
