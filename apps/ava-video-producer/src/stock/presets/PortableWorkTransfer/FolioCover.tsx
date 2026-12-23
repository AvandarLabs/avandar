import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { CoverEntry } from "./CoverEntry";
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
  id: string;
  input: Input;
  folioX: number;
  /** How much of the folio is covered, from 0 to 1. */
  coverage: number;
  /** The folio's own outline, which the cover repeats. */
  outline: FolioOutline;
};

/** What the cover says is inside, seen as far as the cover reaches. */
function _CoverInventory({
  id,
  input,
  folioX,
  coverage,
  outline,
}: Readonly<Props>): ReactNode {
  const { folio, row } = TRANSFER_LAYOUT;
  const clipId = `${id}-folio-cover`;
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
      <clipPath id={clipId}>
        <rect
          x={folioX}
          y={outline.y}
          width={folio.width * coverage}
          height={outline.height}
        />
      </clipPath>
      <g clipPath={coverage === 1 ? undefined : `url(#${clipId})`}>
        {input.artifacts.map((artifact, index) => {
          return (
            <CoverEntry
              key={artifact.id}
              artifact={artifact}
              index={index}
              showIdentityTabs={input.showIdentityTabs}
              x={folioX + folio.padding}
              rowY={row.top + index * row.pitch}
              container={container}
            />
          );
        })}
      </g>
    </>
  );
}

/**
 * The cover that slides over the folio's opening. It carries each artifact's
 * name, and its ID when the cards show theirs, so a closed folio can still be
 * matched with its originals.
 */
export function FolioCover(props: Readonly<Props>): ReactNode {
  const { folioX, coverage, outline } = props;
  return (
    <>
      <SteadyRect
        data-folio-cover="true"
        data-folio-closed={coverage === 1 ? true : undefined}
        x={folioX}
        width={TRANSFER_LAYOUT.folio.width * coverage}
        opacity={coverage === 0 ? 0 : 1}
        {...outline}
      />
      {coverage === 0 ? undefined : <_CoverInventory {...props} />}
    </>
  );
}
