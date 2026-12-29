import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { CoverEntries } from "./CoverEntries";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode, SVGProps } from "react";

/** The paint and height that the folio and its cover share. */
export type FolioOutline = Pick<SVGProps<SVGRectElement>, "fill" | "stroke"> & {
  y: number;
  height: number;
  rx: number;
  strokeWidth: number;
};

type Props = {
  input: Input;
  folioX: number;
  /** How much of the folio is covered, from 0 to 1. */
  coverage: number;
  /** The folio's own outline, which the cover repeats. */
  outline: FolioOutline;
};

/**
 * The cover that slides over the folio's opening. It carries each artifact's
 * name, and its ID when the cards show theirs, so a closed folio can still be
 * matched with its originals. It is blank while it moves, because the cards
 * beside its edge still show the same names.
 */
export function FolioCover({
  input,
  folioX,
  coverage,
  outline,
}: Readonly<Props>): ReactNode {
  const { folio } = TRANSFER_LAYOUT;
  const isClosed = coverage === 1;
  const container = {
    left: folioX,
    top: outline.y,
    width: folio.width,
    height: outline.height,
    radius: outline.rx,
    stroke: outline.strokeWidth / 2,
  };
  return (
    <>
      <SteadyRect
        data-folio-cover="true"
        data-folio-closed={isClosed ? true : undefined}
        x={folioX}
        width={folio.width * coverage}
        opacity={coverage === 0 ? 0 : 1}
        {...outline}
      />
      {isClosed ? (
        <CoverEntries
          input={input}
          x={folioX + folio.padding}
          container={container}
        />
      ) : undefined}
    </>
  );
}
