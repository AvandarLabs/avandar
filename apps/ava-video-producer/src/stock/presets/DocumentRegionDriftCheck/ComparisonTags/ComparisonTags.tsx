import { useContext } from "react";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { getStockRawTextSlot } from "../../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { ComparisonStroke } from "./ComparisonStroke";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Header and fingerprint tags have independent, exact comparison strokes. */
export function ComparisonTags(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const tags = [
    ["saved.header", input.saved.header, 52, 416],
    ["current.header", input.current.header, 508, 416],
    ["saved.fingerprint", input.saved.fingerprint, 52, 450],
    ["current.fingerprint", input.current.fingerprint, 508, 450],
  ] as const;
  return (
    <g>
      {tags.map(([slotId, value, x, y]) => {
        return (
          <LiteralDataText
            key={slotId}
            value={value}
            x={x}
            y={y}
            slotContext={getStockRawTextSlot(slots, slotId)}
          />
        );
      })}
      <ComparisonStroke
        y={412}
        isMatch={input.saved.header === input.current.header}
        frame={frame}
        at={51}
        accent={accent}
      />
      <ComparisonStroke
        y={446}
        isMatch={input.saved.fingerprint === input.current.fingerprint}
        frame={frame}
        at={78}
        accent={accent}
      />
    </g>
  );
}
