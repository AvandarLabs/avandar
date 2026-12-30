import { isTextInsideBox } from "./transferTextBoxHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./PortableWorkTransfer.schema";
import type { TextBox } from "./transferTextBoxHelpers";

/** Where a work's name and its ID stand together, on a card or a cover. */
export type TextArrangement = { label: TextBox; id: TextBox };

type Options = {
  artifact: Input["artifacts"][number];
  role: ResolvedTypeStyle;
  showIdentityTabs: boolean;
  /** Placed from the top left of the card or entry, most wanted first. */
  arrangements: readonly [TextArrangement, ...TextArrangement[]];
  x: number;
  y: number;
};

/**
 * The first arrangement that holds a work's name and its ID at the same time,
 * so neither grows into the other. Falls back to the last one, whose own check
 * then names what is wrong with a text that fits none.
 */
export function getFirstFittingArrangement({
  artifact,
  role,
  showIdentityTabs,
  arrangements,
  x,
  y,
}: Readonly<Options>): TextArrangement {
  const place = (box: TextBox): TextBox => {
    return { ...box, x: x + box.x, y: y + box.y };
  };
  const placed = arrangements.map(({ label, id }) => {
    return { label: place(label), id: place(id) };
  });
  return (
    placed.find(({ label, id }) => {
      return (
        isTextInsideBox({ text: artifact.label, role, box: label }) &&
        (!showIdentityTabs ||
          isTextInsideBox({ text: artifact.id, role, box: id }))
      );
    }) ?? placed[placed.length - 1]
  );
}
