import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { WORDS } from "./capacityPlaceHelpers";
import { CAPACITY_CUES } from "./getSeatingSpan";
import type { TypeStep } from "../../primitives/RoomyLabel/useFittingType";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
type Line = { y: number; bottom: number; step: TypeStep; maxLines: number };

/** The lines of the stage, each with a row of its own. */
const LINES = {
  workspace: { y: 44, bottom: 78, step: "xl", maxLines: 2 },
  capacity: { y: 96, bottom: 124, step: "3xs", maxLines: 2 },
  retained: { y: 173, bottom: 180, step: "3xs", maxLines: 1 },
  example: { y: 577, bottom: 592, step: "3xs", maxLines: 1 },
} as const satisfies Partial<Record<keyof Input["copy"], Line>>;

/** The choice, between what the workspace is and what stays in it. */
const CHOICE = { y: 140, bottom: 154, step: "xs", maxLines: 1 } as const;

/** What the workspace is, what is chosen and what stays as it was. */
export function WorkspaceWords({
  input: { copy, choice },
  frame,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {(["workspace", "capacity", "retained", "example"] as const).map(
        (key) => {
          return (
            <FittedLabel
              key={key}
              text={copy[key]}
              fieldPath={["copy", key]}
              {...{ ...WORDS, ...LINES[key] }}
            />
          );
        },
      )}
      <CueFadeIn
        frame={frame}
        cue={CAPACITY_CUES.chosen}
        last={CAPACITY_CUES.told}
        step="reveal"
      >
        <FittedLabel
          text={choice.label}
          fieldPath={["choice", "label"]}
          {...{ ...WORDS, ...CHOICE }}
        />
      </CueFadeIn>
    </g>
  );
}
