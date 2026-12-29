import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  FIRST_COMMIT_CUE,
  OFFLINE_CUE,
  RETAINED_CUE,
} from "./offlineLedgerScheduleHelpers";
import { useLedgerCasingContainer } from "./useLedgerCasingContainer";
import type { Input } from "./OfflineLedger.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
function _createCaptions({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>) {
  const connection = frame < OFFLINE_CUE ? "connected" : "offline";
  return [
    { key: connection, text: input.copy[connection], y: 65 },
    { key: "surfaceLabel", text: input.surfaceLabel, y: 146 },
    ...(frame >= FIRST_COMMIT_CUE
      ? [{ key: "storage", text: input.copy.storage, y: 514 }]
      : []),
    ...(frame >= RETAINED_CUE
      ? [{ key: "retained", text: input.copy.retained, y: 546 }]
      : []),
    { key: "example", text: input.copy.example, y: 580 },
  ];
}

/** Captions change with connectivity while the completed work remains. */
export function LedgerCopy({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const container = useLedgerCasingContainer(input.deviceShape);
  if (!input.showLabels) {
    return undefined;
  }
  const captions = _createCaptions({ frame, input });
  return (
    <g>
      {captions.map(({ key, text, y }) => {
        const fieldPath = key === "surfaceLabel" ? [key] : ["copy", key];
        return (
          <FitText
            key={y}
            text={text}
            fit={{
              slotId: fieldPath.join("."),
              fieldPath,
              container: key === "surfaceLabel" ? container : undefined,
            }}
            x={480}
            y={y}
            width={600}
            fontSize={14}
            maxLines={2}
            anchor="middle"
            normalizeWhitespace
            breakLongWords
            color={y === 580 ? tokens.color.textMuted : tokens.color.text}
          />
        );
      })}
    </g>
  );
}
