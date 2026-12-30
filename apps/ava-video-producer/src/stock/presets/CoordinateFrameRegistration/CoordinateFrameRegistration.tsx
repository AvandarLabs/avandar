import { getLandmarksFromInput } from "./getLandmarksFromInput";
import { EndMarks } from "./Grids/EndMarks";
import { GridNames } from "./Grids/GridNames";
import { RegistrationGrid } from "./Grids/RegistrationGrid";
import { LandmarkList } from "./LandmarkList/LandmarkList";
import { GridMarks } from "./Marks/GridMarks";
import { GridOverlay } from "./Overlay/GridOverlay";
import { StageHeadings } from "./StageHeadings";
import { useRegistrationInks } from "./useRegistrationInks";
import { useRegistrationType } from "./useRegistrationType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const GRIDS = ["source", "target"] as const;

/**
 * The points stay where they are, and only the way of naming their places
 * changes. The second grid is laid over the first one and slides to where the
 * transform puts it. Then each point is looked up in the second grid, and its
 * new coordinates join the old ones in the list.
 */
export function CoordinateFrameRegistration({
  input,
  frame,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const inks = useRegistrationInks(accent);
  const types = useRegistrationType(input);
  const landmarks = getLandmarksFromInput(input);
  return (
    <g>
      <StageHeadings copy={input.copy} types={types} />
      {GRIDS.map((grid) => {
        return (
          <g key={grid}>
            <RegistrationGrid {...{ grid, frame }} />
            <EndMarks grid={grid} type={types.numbers} />
            <GridNames {...{ grid, inks, types }} frames={input.frames} />
          </g>
        );
      })}
      <GridOverlay {...{ input, frame, inks, types, id }} />
      {GRIDS.map((grid) => {
        return <GridMarks key={grid} {...{ landmarks, grid, frame, inks }} />;
      })}
      <LandmarkList
        {...{ landmarks, frame, inks }}
        hasPairs={input.showCoordinatePairs}
        type={types.list}
      />
    </g>
  );
}
