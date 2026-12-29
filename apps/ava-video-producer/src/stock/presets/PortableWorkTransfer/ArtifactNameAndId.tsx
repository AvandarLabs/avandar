import { getLetterTop } from "./letterReachHelpers";
import { TransferText } from "./TransferText";
import { useTransferTextRole } from "./useTransferTextRole";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { TextArrangement } from "./getFirstFittingArrangement";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = {
  artifact: Input["artifacts"][number];
  index: number;
  /** Which of the work's appearances this is, to tell their texts apart. */
  appearance: "original" | "copy" | "cover";
  boxes: TextArrangement;
  showIdentityTabs: boolean;
  /** Where the room for both texts ends. */
  bottom: number;
  /** The card or cover that both texts must stay inside. */
  geometry: Pick<TextFitHint, "container" | "unsupportedGeometry">;
};

/**
 * A work's name, and its ID under it if IDs are shown. The name has the room
 * down to its ID, or all of it when the ID is hidden.
 */
export function ArtifactNameAndId({
  artifact,
  index,
  appearance,
  boxes,
  showIdentityTabs,
  bottom,
  geometry,
}: Readonly<Props>): ReactNode {
  const role = useTransferTextRole();
  const getFit = (field: "label" | "id"): TextFitHint => {
    return {
      ...geometry,
      slotId: `artifacts.${index}.${appearance}.${field}`,
      fieldPath: ["artifacts", index, field],
    };
  };
  const { label, id } = artifact;
  const idTop = getLetterTop({ text: id, role, box: boxes.id });
  return (
    <g>
      <TransferText
        text={label}
        box={boxes.label}
        bottom={showIdentityTabs ? idTop : bottom}
        fit={getFit("label")}
      />
      {showIdentityTabs ? (
        <TransferText
          text={id}
          box={boxes.id}
          bottom={bottom}
          fit={getFit("id")}
        />
      ) : undefined}
    </g>
  );
}
