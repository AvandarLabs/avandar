import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useDialogueLine } from "../useDialogueLine";
import { DIALOGUE_SEATS } from "./DialoguePeople.constants";
import type { ReactNode } from "react";

type Props = {
  person: keyof typeof DIALOGUE_SEATS;
  /** How far the arms are up, from 0 to 1. */
  raised: number;
  color: string;
};

/** Where raised hands are, from the shoulders. */
const HANDS = {
  /** One hand toward the worker. */
  participant: [[38, -9]],
  /** One hand toward the participant. */
  worker: [[-38, -9]],
  /** Both hands, one toward each of the two. */
  interpreter: [
    [-34, -15],
    [34, -15],
  ],
} as const;

/**
 * The gesture of whoever is talking, drawn by `DialoguePerson` in place of the
 * arms their glyph rests with. Nothing is drawn while the arms are down.
 */
export function RaisedArms({
  person,
  raised,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = useDialogueLine("arms");
  if (raised === 0) {
    return undefined;
  }
  const { x, y } = DIALOGUE_SEATS[person];
  const arms = HANDS[person].map(([dx, dy]) => {
    return `M${x} ${y} L${x + dx * raised} ${y + dy * raised}`;
  });
  return (
    <g data-gesture={person}>
      <SteadyShape
        shape={{ kind: "path", d: arms.join(" ") }}
        profile={tokens.sketch.shape}
        stroke={color}
        strokeWidth={line}
        strokeLinecap="round"
      />
    </g>
  );
}
