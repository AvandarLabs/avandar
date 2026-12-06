import { GenericText } from "../../graphics-common/GenericText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getReleaseNotchBounds,
  type ReleaseNotch,
} from "./getReleaseNotchBounds";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactElement, ReactNode, SVGProps } from "react";

type Props = {
  children: ReactElement<SVGProps<SVGTextElement> & { children: number }>;
  fit: TextFitHint;
  notch?: ReleaseNotch;
};

/** Paints issue numbers in the data role and preserves native Classic SVG. */
export function ReleaseOrdinalText({
  children,
  fit,
  notch,
}: Readonly<Props>): ReactNode {
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const { x, y, textAnchor, children: ordinal } = children.props;
  const slot = getSingleLineSlotFromHint({
    item: "release-repair-obligations",
    tokenPath: "text.graphic.data",
    role: data,
    fontSize: data.fontSize,
    text: String(ordinal),
    x: Number(x),
    y: Number(y),
    anchor: textAnchor === "middle" ? "middle" : "start",
    hint: fit,
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: notch
      ? { ...slot, availableBounds: getReleaseNotchBounds(slot, notch) }
      : slot,
  });
  if (!fitted || fitted.profile === "classic") {
    return fitted ? children : null;
  }
  return (
    <GenericText
      x={slot.x}
      y={slot.y}
      anchor={slot.anchor ?? "start"}
      role={data}
      style={fitted.style}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    >
      {slot.text}
    </GenericText>
  );
}
