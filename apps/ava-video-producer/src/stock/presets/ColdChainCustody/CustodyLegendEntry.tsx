import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyFactMark } from "./CustodyFactMark";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  column: number;
  row: number;
};
function _getEntry({
  input,
  column,
  row,
}: Pick<Props, "input" | "column" | "row">) {
  const monitoring = ["logged", "review", "missing"] as const;
  const seals = ["intact", "broken", "unknown"] as const;
  const captions = [
    ["logged", "review", "missing"],
    ["acknowledged", "receiptMissing"],
    ["sealIntact", "sealBroken", "sealUnknown"],
  ] as const;
  const total = input.crates.filter((crate) => {
    const final = crate.checkpoints[2];
    return column === 0
      ? final.state === monitoring[row]
      : column === 1
        ? final.acknowledged === (row === 0)
        : final.seal === seals[row];
  }).length;
  const fact =
    column === 0
      ? { kind: "monitoring" as const, value: monitoring[row] }
      : column === 1
        ? { kind: "acknowledgement" as const, value: row === 0 }
        : { kind: "seal" as const, value: seals[row] };
  return { captionKey: captions[column][row]!, total, fact };
}
/** One labeled fact has a final subtotal independent of the other columns. */
export function CustodyLegendEntry(props: Readonly<Props>): ReactNode {
  const { input, frame, accent, column, row } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const x = 32 + column * 305;
  const y = 415 + row * 48;
  const { captionKey, total, fact } = _getEntry({ input, column, row });
  if (column === 0 && !input.showMonitoring) {
    return null;
  }
  const opacity = motion.ramp(frame, 116, motion.scale(10));
  return (
    <g>
      <CustodyFactMark {...fact} x={x} y={y - 3} accent={accent} />
      <SceneLabel
        text={input.copy[captionKey]}
        fit={{ slotId: `copy.${captionKey}`, fieldPath: ["copy", captionKey] }}
        x={x + 16}
        y={y}
        width={280}
        lines={3}
      />
      {input.showLedger ? (
        <MeasuredSvgText
          role="data"
          fit={{ slotId: `totals.${captionKey}`, fieldPath: ["crates"] }}
          nativePresentation={{ opacity }}
        >
          <text
            data-fact-total={`${column}-${row}`}
            x={x}
            y={y + 20}
            fill={tokens.color.text}
            fontFamily={tokens.text.graphic.data.fontFamily}
            fontWeight={tokens.text.graphic.data.fontWeight}
            fontSize={tokens.text.graphic.data.fontSize}
            opacity={opacity}
          >
            {total}
          </text>
        </MeasuredSvgText>
      ) : undefined}
    </g>
  );
}
