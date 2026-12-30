import { ArtifactNameAndId } from "./ArtifactNameAndId";
import { getFirstFittingArrangement } from "./getFirstFittingArrangement";
import { getLetterTop } from "./letterReachHelpers";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import { useTransferLabelGeometry } from "./useTransferLabelGeometry";
import { useTransferTextRole } from "./useTransferTextRole";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { TextArrangement } from "./getFirstFittingArrangement";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  x: number;
  /** The whole cover, which every entry must stay inside. */
  container: TextFitContainer;
};

const ENTRY_WIDTH =
  TRANSFER_LAYOUT.folio.width - 2 * TRANSFER_LAYOUT.folio.padding;

/** The entry's one column, which both of its texts use. */
const COLUMN = { x: 0, width: ENTRY_WIDTH };

/**
 * From the most like the card inside to the most compact, with `y` from the
 * top of the row that an entry shares with the card it names. Each keeps the
 * name and the ID apart at their full line counts, except the last, which only
 * the longest names with the longest IDs need.
 */
const ARRANGEMENTS: readonly [TextArrangement, ...TextArrangement[]] = [
  {
    label: { ...COLUMN, y: 15, fontSize: 14, maxLines: 2 },
    id: { ...COLUMN, y: 62, fontSize: 12, maxLines: 2 },
  },
  {
    label: { ...COLUMN, y: 11, fontSize: 14, maxLines: 3 },
    id: { ...COLUMN, y: 63.7, fontSize: 12, maxLines: 2 },
  },
  {
    label: { ...COLUMN, y: 13, fontSize: 12, maxLines: 3 },
    id: { ...COLUMN, y: 62, fontSize: 12, maxLines: 2 },
  },
  {
    label: { ...COLUMN, y: 12, fontSize: 14, maxLines: 2 },
    id: { ...COLUMN, y: 47, fontSize: 12, maxLines: 3 },
  },
  {
    label: { ...COLUMN, y: 13, fontSize: 12, maxLines: 2 },
    id: { ...COLUMN, y: 46, fontSize: 12, maxLines: 3 },
  },
  {
    label: { ...COLUMN, y: 9, fontSize: 12, maxLines: 3 },
    id: { ...COLUMN, y: 54, fontSize: 12, maxLines: 3 },
  },
];

/**
 * The cover's list of the work inside: a name each, and its ID if IDs are
 * shown. There are no lines between the entries, so each one's room ends where
 * the next name begins.
 */
export function CoverEntries({
  input,
  x,
  container,
}: Readonly<Props>): ReactNode {
  const role = useTransferTextRole();
  const geometry = { ...useTransferLabelGeometry(), container };
  const { showIdentityTabs } = input;
  const { row } = TRANSFER_LAYOUT;
  const entries = input.artifacts.map((artifact, index) => {
    const boxes = getFirstFittingArrangement({
      artifact,
      role,
      showIdentityTabs,
      arrangements: ARRANGEMENTS,
      x,
      y: row.top + index * row.pitch,
    });
    return { artifact, boxes };
  });
  const coverBottom = container.top + container.height - container.stroke;
  return entries.map(({ artifact, boxes }, index) => {
    const below = entries.at(index + 1);
    const nextTop =
      below &&
      getLetterTop({
        text: below.artifact.label,
        role,
        box: below.boxes.label,
      });
    return (
      <ArtifactNameAndId
        key={artifact.id}
        appearance="cover"
        bottom={nextTop ?? coverBottom}
        {...{ artifact, index, boxes, showIdentityTabs, geometry }}
      />
    );
  });
}
