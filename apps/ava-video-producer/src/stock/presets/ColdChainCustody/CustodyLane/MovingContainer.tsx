import { ObjectGlyph } from "../../../primitives/ObjectGlyph/ObjectGlyph";
import { ContainerIdentityLabel as FitText } from "../ContainerIdentityLabel";
import { type Props as CustodyLaneProps } from "./CustodyLaneShared.types";
import type { ReactNode } from "react";

type Props = {
  crate: CustodyLaneProps["crate"];
  index: number;
  x: number;
  y: number;
  accent: string;
  showIdentity: boolean;
};
/** The container itself, with its identity ribbon when shown. */
export function MovingContainer({
  crate,
  index,
  x,
  y,
  accent,
  showIdentity,
}: Readonly<Props>): ReactNode {
  return (
    <g data-moving-container={crate.id} transform={`translate(${x} ${y})`}>
      <ObjectGlyph
        kind={crate.kind === "carrier" ? "resource" : "box"}
        x={0}
        y={0}
        size={26}
        color={accent}
      />
      {showIdentity ? (
        <FitText
          offset={{ x, y }}
          text={crate.id}
          x={22}
          y={-5}
          width={185}
          fontSize={12}
          maxLines={2}
          breakLongWords
          normalizeWhitespace
          fit={{
            slotId: `crates.${index}.id`,
            fieldPath: ["crates", index, "id"],
          }}
        />
      ) : undefined}
    </g>
  );
}
