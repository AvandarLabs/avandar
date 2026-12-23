import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
/* oxlint-disable-next-line video-theme/no-preset-painter-imports --
   This label draws one measured line at a time, for curated roles only. */
import { GenericText } from "../../../graphics-common/GenericText";
import { buildSlotIssuesMessage } from "../../../textFit/buildSlotIssuesMessage";
import {
  getWrappedSlotFromHint,
  withContainer,
} from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ForkLabelProps } from "./ForkLabel";
import type { ReactNode } from "react";

type Props = ForkLabelProps & { fontSize: number; lineGap: number };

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
  const { bounds, container } = fit ?? {};
  const bottom = container
    ? container.top + container.height - container.stroke
    : bounds && bounds.y + bounds.height;
  const slot = {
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
      maxLines:
        bottom === undefined
          ? 256
          : 1 + Math.floor((bottom - y) / (fontSize + lineGap)),
      breakLongWords: true,
      normalizeWhitespace: false,
      hint: { ...fit, container: undefined },
    }),
    preserveTokens: { lineGap },
  };
  return container ? withContainer({ slot, container }) : slot;
}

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

/** Wraps curated fork text while preserving its spaces and first baseline. */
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
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     ForkLabel sends only curated roles here. Classic wraps with its own
     conservative widths and draws one Text per line. */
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

type PaintOptions = Pick<Props, "text" | "x" | "y" | "fill"> & {
  fitted: StockTextLayout & { profile: "generic" };
  roleStyle: ResolvedTypeStyle;
  slotId?: string;
  filter?: string;
};
