import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ColdChainCheckedRawText } from "./ColdChainCheckedRawText";
import { COLD_CHAIN_LEGEND_KEYS } from "./ColdChainCustodyTextGeometry";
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
  const key = COLD_CHAIN_LEGEND_KEYS[column][row];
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
  return { key, total, fact };
}
/** One labeled fact has a final subtotal independent of the other columns. */
export function CustodyLegendEntry({
  input,
  frame,
  accent,
  column,
  row,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const x = 32 + column * 305;
  const y = 415 + row * 48;
  const { key, total, fact } = _getEntry({ input, column, row });
  if (column === 0 && !input.showMonitoring) {
    return null;
  }
  const totalOpacity = motion.ramp(frame, 116, motion.scale(10));
  return (
    <g>
      <CustodyFactMark {...fact} x={x} y={y - 3} accent={accent} />
      <SceneLabel slotId={`copy.${key}`} />
      {input.showLedger ? (
        <ColdChainCheckedRawText
          slotId={`totals.${key}`}
          fill={tokens.color.text}
          opacity={totalOpacity}
        >
          <text
            data-fact-total={`${column}-${row}`}
            x={x}
            y={y + 20}
            fill={tokens.color.text}
            fontFamily={tokens.text.graphic.data.fontFamily}
            fontWeight={tokens.text.graphic.data.fontWeight}
            fontSize={tokens.text.graphic.data.fontSize}
            opacity={totalOpacity}
          >
            {total}
          </text>
        </ColdChainCheckedRawText>
      ) : undefined}
    </g>
  );
}
