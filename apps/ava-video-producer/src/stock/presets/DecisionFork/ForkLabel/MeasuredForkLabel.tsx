import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../../graphics-common/GenericText";
import { buildSlotIssuesMessage } from "../../../textFit/buildSlotIssuesMessage";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ForkLabelProps } from "./ForkLabel";
import type { ReactNode } from "react";

type Props = ForkLabelProps & { fontSize: number; lineGap: number };

/**
 * Wraps curated fork text without losing literal spaces or moving its
 * baseline.
 */
export function MeasuredForkLabel(props: Readonly<Props>): ReactNode {
  const { role = "choice", fit } = props;
  const collector = useTextFitCollector();
  const roleStyle = GraphicThemeHooks.useGraphicTokens().text.graphic[role];
  const filter = GraphicThemeHooks.useGraphicFilter(`text.graphic.${role}`);
  const slot = _getForkSlot({ ...props, roleStyle });
  const measured = collector?.report(slot) ?? getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    if (collector) {
      return null;
    }
    throw new Error(buildSlotIssuesMessage(measured.issues));
  }
  const fitted = measured.value;
  if (fitted.profile !== "generic") {
    throw new Error("Measured fork labels require a curated role.");
  }
  return _paintFork({
    ...props,
    fitted,
    roleStyle,
    filter,
    slotId: fit?.slotId,
  });
}
type ForkSlotOptions = Omit<Props, "fill"> & { roleStyle: ResolvedTypeStyle };

function _getForkSlot({
  text,
  x,
  y,
  width = 168,
  role = "choice",
  fontSize,
  lineGap,
  fit,
  roleStyle,
}: Readonly<ForkSlotOptions>) {
  return {
    ...getWrappedSlotFromHint({
      item: "decision-fork",
      role: roleStyle,
      tokenPath: `text.graphic.${role}`,
      text,
      x,
      y,
      width,
      fontSize,
      anchor: "middle",
      maxLines: fit?.bounds
        ? 1 +
          Math.floor(
            (fit.bounds.y + fit.bounds.height - y) / (fontSize + lineGap),
          )
        : 256,
      breakLongWords: true,
      normalizeWhitespace: false,
      hint: fit,
    }),
    preserveTokens: { lineGap },
  };
}

type PaintOptions = Pick<Props, "text" | "x" | "y" | "fill"> & {
  fitted: StockTextLayout & { profile: "generic" };
  roleStyle: ResolvedTypeStyle;
  slotId?: string;
  filter?: string;
};

function _paintFork({
  fitted,
  roleStyle,
  text,
  x,
  y,
  fill,
  filter,
  slotId,
}: Readonly<PaintOptions>): ReactNode {
  const firstBaseline = fitted.layout.lines[0]?.baseline ?? 0;
  return (
    <g aria-label={text}>
      {fitted.layout.lines.map((line) => {
        return (
          <GenericText
            key={line.start}
            x={x}
            y={y + line.baseline - firstBaseline}
            anchor="middle"
            role={roleStyle}
            style={fitted.style}
            run={line.run}
            slotId={slotId}
            fill={fill}
            filter={filter}
          >
            {text.slice(line.start, line.end)}
          </GenericText>
        );
      })}
    </g>
  );
}
