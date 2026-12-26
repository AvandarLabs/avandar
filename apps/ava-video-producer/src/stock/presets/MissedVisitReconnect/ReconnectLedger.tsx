import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReconnectLedgerAttemptTotal } from "./ReconnectLedgerAttemptTotal/ReconnectLedgerAttemptTotal";
import { ReconnectOutcomes } from "./ReconnectOutcomes";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Unique people, attempts and exclusive outcomes retain separate totals. */
export function ReconnectLedger({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const numAttempts = input.cases.reduce((sum, item) => {
    return sum + item.attempts;
  }, 0);
  return (
    <g
      opacity={motion.ramp(frame, 115, motion.scale(10), motion.reveal.easing)}
    >
      <ReconnectOutcomes input={input} />
      <SceneLabel
        fit={{ slotId: "copy.group", fieldPath: ["copy", "group"] }}
        text={input.copy.group}
        x={32}
        y={562}
        width={400}
        lines={3}
      />
      <MeasuredSvgText
        role="label"
        fit={{ slotId: "ledger.group.total", fieldPath: ["cases"] }}
      >
        <text
          data-group-total={input.cases.length}
          x={440}
          y={562}
          fill={tokens.color.text}
          fontSize={tokens.text.graphic.label.fontSize}
          fontFamily={tokens.text.graphic.label.fontFamily}
          fontWeight={tokens.text.graphic.label.fontWeight}
        >
          {input.cases.length}
        </text>
      </MeasuredSvgText>
      <ReconnectLedgerAttemptTotal {...{ input, numAttempts, tokens }} />
    </g>
  );
}
