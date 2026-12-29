import { ContainerIdentityLabel } from "../ContainerIdentityLabel";
import { CustodyObjectGlyph } from "../CustodyObjectGlyph";
import type { RowPlace } from "../getCustodyLayoutFromInput";
import type { Props as CustodyLaneProps } from "./CustodyLaneShared.types";
import type { ReactNode } from "react";

type Props = {
  crate: CustodyLaneProps["crate"];
  index: number;
  place: RowPlace;
  /** The middle of the container on this frame. */
  x: number;
  accent: string;
  showIdentity: boolean;
};

/** The container itself, with its identity ribbon when shown. */
export function MovingContainer({
  crate,
  index,
  place,
  x,
  accent,
  showIdentity,
}: Readonly<Props>): ReactNode {
  return (
    <g
      data-moving-container={crate.id}
      transform={`translate(${x} ${place.y})`}
    >
      <CustodyObjectGlyph
        part="container"
        kind={crate.kind === "carrier" ? "resource" : "box"}
        x={0}
        y={0}
        size={place.containerSize}
        color={accent}
      />
      {showIdentity ? (
        <ContainerIdentityLabel text={crate.id} {...{ index, place }} />
      ) : undefined}
    </g>
  );
}
