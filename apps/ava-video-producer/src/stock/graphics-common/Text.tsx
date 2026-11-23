import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicText } from "./ClassicText";
import { GenericText } from "./GenericText";
import { getEffectiveStockTextStyle } from "./getEffectiveStockTextStyle";
import { getScalarTextFromChildren } from "./getScalarTextFromChildren";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../contracts/stockTextLayout/stockTextLayout.types";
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
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  return measured.value;
}

function _getMetricStyle(
  effective: ReturnType<typeof getEffectiveStockTextStyle>,
  checkedLayout?: StockTextLayout,
) {
  if (checkedLayout) {
    return checkedLayout.style;
  }
  const metricStyle = getTextStyleFromTypeStyle({
    role: effective.role,
    sizePx: effective.fontSize,
    defaultLineHeight: 1,
  });
  if (!metricStyle.ok) {
    throw new Error(
      `Invalid raw stock text style: ${JSON.stringify(metricStyle.issues)}`,
    );
  }
  return metricStyle.value;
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
  const style = text[role];
  const effective = getEffectiveStockTextStyle({
    role: style,
    codeRole: text.code,
    fontSizes: theme.mantine.fontSizes,
    size,
    fittedSize,
    mono,
  });
  const checkedLayout = _getCheckedLayout(props, effective);
  const metricStyle = _getMetricStyle(effective, checkedLayout);
  if (metricStyle.profile === "generic") {
    return (
      <GenericText
        {...paintProps}
        role={style}
        style={metricStyle}
        run={
          checkedLayout?.profile === "generic"
            ? checkedLayout.layout.lines[0]?.run
            : undefined
        }
        slotId={props.slotContext?.slotId}
      />
    );
  }
  return (
    <ClassicText
      {...paintProps}
      style={style}
      fontSize={effective.fontSize}
      fontFamily={effective.role.fontFamily}
    />
  );
}
