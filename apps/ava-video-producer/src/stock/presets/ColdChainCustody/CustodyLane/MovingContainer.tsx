import { ObjectGlyph } from "../../../primitives/ObjectGlyph/ObjectGlyph";
import { SceneLabel } from "../SceneLabel";
import { type Props as CustodyLaneProps } from "./CustodyLaneShared.types";
import type { ReactNode } from "react";

type Props = {
  crate: CustodyLaneProps["crate"];
  crateIndex: number;
  x: number;
  y: number;
  accent: string;
  showIdentity: boolean;
};
/** The container itself, with its identity ribbon when shown. */
export function MovingContainer({
  crate,
  crateIndex,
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
        <SceneLabel slotId={`crates.${crateIndex}.id`} />
      ) : undefined}
    </g>
  );
}
