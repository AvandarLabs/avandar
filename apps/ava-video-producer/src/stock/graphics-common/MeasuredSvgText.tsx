import { measureSlotForPaint } from "../textFit/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericText } from "./GenericText";
import { getScalarTextFromChildren } from "./getScalarTextFromChildren";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../textFit/textFit.types";
import type { GraphicTextRole } from "./graphicCommon.types";
import type { ReactElement, ReactNode, SVGProps } from "react";

type Props = {
  children: ReactElement<SVGProps<SVGTextElement>>;
  role: GraphicTextRole;
  fit?: TextFitHint;
  offset?: { x: number; y: number };
  /** Authored SVG presentation to apply to the curated run. */
  nativePresentation?: Pick<
    SVGProps<SVGTextElement>,
    "aria-label" | "opacity" | "xmlSpace"
  > & {
    /** Tracking in SVG viewBox pixels at this frame. */
    letterSpacing?: number;
  };
};

function _offsetSlot(
  slot: SingleLineTextSlot,
  offset: NonNullable<Props["offset"]>,
): SingleLineTextSlot {
  const { availableBounds } = slot;
  return {
    ...slot,
    x: slot.x + offset.x,
    y: slot.y + offset.y,
    availableBounds: availableBounds && {
      ...availableBounds,
      x: availableBounds.x + offset.x,
      y: availableBounds.y + offset.y,
    },
  };
}

type SlotOptions = Pick<Props, "children" | "role" | "fit"> & {
  tokens: ResolvedTypeStyle;
  item: string;
  letterSpacingPx?: number;
};

function _getNativeTextSlot({
  children,
  role,
  fit,
  tokens,
  item,
  letterSpacingPx,
}: Readonly<SlotOptions>): SingleLineTextSlot {
  const { x, y, fontSize, textAnchor } = children.props;
  const sizePx = Number(fontSize);
  return getSingleLineSlotFromHint({
    item,
    tokenPath: `text.graphic.${role}`,
    role: {
      ...tokens,
      fontStyle: undefined,
      letterSpacing:
        letterSpacingPx === undefined ? undefined : letterSpacingPx / sizePx,
      textTransform: undefined,
      fontVariantNumeric: undefined,
      strokeWidth: undefined,
      alpha: 1,
    },
    text: getScalarTextFromChildren(children.props.children),
    fontSize: sizePx,
    x: Number(x),
    y: Number(y),
    anchor:
      textAnchor === "middle" || textAnchor === "end" ? textAnchor : "start",
    hint: fit,
  });
}

function _getDataAttributes(props: SVGProps<SVGTextElement>) {
  return Object.fromEntries(
    Object.entries(props).filter(([key]) => {
      return key.startsWith("data-");
    }),
  );
}

/**
 * Measures native SVG text and returns the authored element unchanged in
 * Classic. The child and its fit box use local coordinates. An offset moves
 * both for measurement, and the enclosing SVG group moves the painted text.
 * Use nativePresentation to supply per-frame tracking or to keep an original
 * accessible label while the visible text shows whitespace markers.
 */
export function MeasuredSvgText({
  children,
  role,
  fit,
  offset,
  nativePresentation,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens().text.graphic[role];
  const slot = _getNativeTextSlot({
    children,
    role,
    fit,
    tokens,
    item: collector?.item ?? "stock-graphic",
    letterSpacingPx: nativePresentation?.letterSpacing,
  });
  const measured = measureSlotForPaint({
    collector,
    slot: offset ? _offsetSlot(slot, offset) : slot,
  });
  if (!measured || measured.profile === "classic") {
    return measured ? children : null;
  }
  return (
    <GenericText
      dataAttributes={_getDataAttributes(children.props)}
      x={slot.x}
      y={slot.y}
      anchor={slot.anchor ?? "start"}
      role={slot.role}
      fill={children.props.fill}
      style={measured.style}
      run={measured.layout.lines[0]?.run}
      slotId={fit?.slotId}
      ariaLabel={nativePresentation?.["aria-label"]}
      opacity={nativePresentation?.opacity}
      xmlSpace={nativePresentation?.xmlSpace}
    >
      {slot.text}
    </GenericText>
  );
}
