import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { buildSlotIssuesMessage } from "../textFit/buildSlotIssuesMessage";
import {
  buildOwnBoundsIssuesMessage,
  getTextFitInsideOwnBounds,
} from "../textFit/getTextFitInsideOwnBounds";
import { getSingleLineSlotFromHint } from "../textFit/textFitSlotHelpers";
import { usePaintMeasuredTextFit } from "../textFit/usePaintMeasuredTextFit";
import { useTextFitCollector } from "../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicText } from "./ClassicText";
import { GenericText } from "./GenericText";
import { getEffectiveStockTextStyle } from "./getEffectiveStockTextStyle";
import { getScalarTextFromChildren } from "./getScalarTextFromChildren";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../textFit/textFit.types";
import type { GraphicTextRole } from "./graphicCommon.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  children: ReactNode;
  role?: GraphicTextRole;
  size?: string;
  fittedSize?: number;
  fill?: string;
  anchor?: "start" | "middle" | "end";
  mono?: boolean;
  slotContext?: SingleLineTextSlot;
  /** Slot identity, geometry, and admission policy for fit checks. */
  fit?: TextFitHint;
};

type EffectiveStyle = ReturnType<typeof getEffectiveStockTextStyle>;

type FitLayoutOptions = {
  props: Readonly<Props>;
  effective: EffectiveStyle;
  collector: ReturnType<typeof useTextFitCollector>;
  isPaintMeasured: ReturnType<typeof usePaintMeasuredTextFit>;
};

type MetricStyleOptions = {
  effective: EffectiveStyle;
  checkedLayout: StockTextLayout | undefined;
  props: Pick<Props, "fit">;
};

type ReportFitOptions = {
  props: Readonly<Props>;
  effective: EffectiveStyle;
  collector: ReturnType<typeof useTextFitCollector>;
  role: GraphicTextRole;
  anchor: NonNullable<Props["anchor"]>;
};

function _doesContextMatch(
  props: Readonly<Props>,
  effective: ReturnType<typeof getEffectiveStockTextStyle>,
): boolean {
  const slot = props.slotContext;
  if (!slot) {
    return true;
  }
  const fields = [
    "fontId",
    "fontFamily",
    "fontWeight",
    "fontStyle",
    "letterSpacing",
    "lineHeight",
    "textTransform",
    "fontVariantNumeric",
    "strokeWidth",
  ] as const;
  return (
    slot.text === getScalarTextFromChildren(props.children) &&
    slot.x === props.x &&
    slot.y === props.y &&
    (slot.anchor ?? "start") === (props.anchor ?? "start") &&
    slot.fontSize === effective.fontSize &&
    fields.every((field) => {
      return slot.role[field] === effective.role[field];
    })
  );
}

function _getCheckedLayout(
  props: Readonly<Props>,
  effective: ReturnType<typeof getEffectiveStockTextStyle>,
): StockTextLayout | undefined {
  if (!props.slotContext) {
    return undefined;
  }
  if (!_doesContextMatch(props, effective)) {
    throw new Error(
      `${props.slotContext.item}/${props.slotContext.slotId}: invalid-input slotContext`,
    );
  }
  const measured = getStockTextLayoutFromSlot({
    ...props.slotContext,
    ...effective,
    text: getScalarTextFromChildren(props.children),
    x: props.x,
    y: props.y,
    anchor: props.anchor,
  });
  if (!measured.ok) {
    throw new Error(buildSlotIssuesMessage(measured.issues));
  }
  return measured.value;
}

/** Checks drawing-time text after resolving the contract's fit mode. */
function _getFitLayout({
  props,
  effective,
  collector,
  isPaintMeasured,
}: Readonly<FitLayoutOptions>): StockTextLayout | undefined {
  const { fit, slotContext } = props;
  if (collector || slotContext || fit?.skip || (!fit && !isPaintMeasured)) {
    return undefined;
  }
  const slot = getSingleLineSlotFromHint({
    item: "stock-graphic",
    role: effective.role,
    tokenPath: `text.graphic.${props.role ?? "body"}`,
    text: getScalarTextFromChildren(props.children),
    fontSize: effective.fontSize,
    x: props.x,
    y: props.y,
    anchor: props.anchor ?? "start",
    hint: fit,
  });
  const measured =
    isPaintMeasured === false
      ? getStockTextLayoutFromSlot(slot)
      : getTextFitInsideOwnBounds(slot);
  if (!measured.ok) {
    throw new Error(
      isPaintMeasured === false
        ? buildSlotIssuesMessage(measured.issues)
        : buildOwnBoundsIssuesMessage(measured.issues),
    );
  }
  // Unhinted text paints with its default single-line style.
  return fit ? measured.value : undefined;
}

function _getMetricStyle({
  effective,
  checkedLayout,
  props,
}: Readonly<MetricStyleOptions>) {
  if (checkedLayout) {
    return checkedLayout.style;
  }
  const metricStyle = getTextStyleFromTypeStyle({
    role: effective.role,
    sizePx: effective.fontSize,
    defaultLineHeight: props.fit ? 1.3 : 1,
  });
  if (!metricStyle.ok) {
    throw new Error(
      `Invalid raw stock text style: ${JSON.stringify(metricStyle.issues)}`,
    );
  }
  return metricStyle.value;
}

function _reportFit({
  props,
  effective,
  collector,
  role,
  anchor,
}: Readonly<ReportFitOptions>): boolean {
  if (collector && !props.slotContext && !props.fit?.skip) {
    const reported = collector.report(
      getSingleLineSlotFromHint({
        item: collector.item,
        role: effective.role,
        tokenPath: `text.graphic.${role}`,
        text: getScalarTextFromChildren(props.children),
        fontSize: effective.fontSize,
        x: props.x,
        y: props.y,
        anchor,
        hint: props.fit,
      }),
    );
    if (!reported.ok) {
      return false;
    }
  }
  return true;
}

/**
 * SVG text in a graphic type role (`body` unless named), for headings,
 * labels, and figures inside a stock graphic. `size` sets the text at
 * another step of the theme's type scale, such as a study heading at `29`.
 * `fittedSize` is a size measured against glyph widths, such as a word
 * fitted to its mask, and stays put when the type scale changes. `fill` is
 * a content colour, and `mono` draws in the code role's face.
 */
export function Text(props: Readonly<Props>): ReactNode {
  const { role = "body", anchor = "start", size, fittedSize, mono } = props;
  const text = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const filter = GraphicThemeHooks.useGraphicFilter(`text.graphic.${role}`);
  const paintProps = { ...props, anchor, filter };
  const effective = getEffectiveStockTextStyle({
    role: text[role],
    codeRole: text.code,
    fontSizes: theme.mantine.fontSizes,
    ...{ size, fittedSize, mono },
  });
  const collector = useTextFitCollector();
  const isPaintMeasured = usePaintMeasuredTextFit();
  if (!_reportFit({ props, effective, collector, role, anchor })) {
    return null;
  }
  const checkedLayout =
    _getCheckedLayout(props, effective) ??
    _getFitLayout({ props, effective, collector, isPaintMeasured });
  const metricStyle = _getMetricStyle({ effective, checkedLayout, props });
  if (metricStyle.profile === "generic") {
    return (
      <GenericText
        {...paintProps}
        role={text[role]}
        style={metricStyle}
        run={
          checkedLayout?.profile === "generic"
            ? checkedLayout.layout.lines[0]?.run
            : undefined
        }
        slotId={props.slotContext?.slotId ?? props.fit?.slotId}
      />
    );
  }
  return (
    <ClassicText
      {...paintProps}
      style={text[role]}
      fontSize={effective.fontSize}
      fontFamily={effective.role.fontFamily}
    />
  );
}
