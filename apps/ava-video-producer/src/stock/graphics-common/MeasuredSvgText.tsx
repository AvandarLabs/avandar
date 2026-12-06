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
};

function _getNativeTextSlot({
  children,
  role,
  fit,
  tokens,
  item,
}: Readonly<SlotOptions>): SingleLineTextSlot {
  const { x, y, fontSize, textAnchor } = children.props;
  return getSingleLineSlotFromHint({
    item: item,
    tokenPath: `text.graphic.${role}`,
    role: {
      ...tokens,
      fontStyle: undefined,
      letterSpacing: undefined,
      textTransform: undefined,
      fontVariantNumeric: undefined,
      strokeWidth: undefined,
      alpha: 1,
    },
    text: getScalarTextFromChildren(children.props.children),
    fontSize: Number(fontSize),
    x: Number(x),
    y: Number(y),
    anchor:
      textAnchor === "middle" || textAnchor === "end" ? textAnchor : "start",
    hint: fit,
  });
}

/** Measures a native SVG text element and preserves its Classic attributes. */
export function MeasuredSvgText({
  children,
  role,
  fit,
  offset,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens().text.graphic[role];
  const slot = _getNativeTextSlot({
    children,
    role,
    fit,
    tokens,
    item: collector?.item ?? "stock-graphic",
  });
  const measured = measureSlotForPaint({
    collector,
    slot: collector && offset ? _offsetSlot(slot, offset) : slot,
  });
  if (!measured || measured.profile === "classic") {
    return measured ? children : null;
  }
  const dataAttributes = Object.fromEntries(
    Object.entries(children.props).filter(([key]) => {
      return key.startsWith("data-");
    }),
  );
  return (
    <GenericText
      dataAttributes={dataAttributes}
      x={slot.x}
      y={slot.y}
      anchor={slot.anchor ?? "start"}
      role={slot.role}
      fill={children.props.fill}
      style={measured.style}
      run={measured.layout.lines[0]?.run}
      slotId={fit?.slotId}
    >
      {slot.text}
    </GenericText>
  );
}
