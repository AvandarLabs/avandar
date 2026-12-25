import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SHADE_CUES } from "../shadeCues.constants";
import { ShadeKey } from "./ShadeKey";
import { useKeyRooms } from "./useKeyRooms";
import type { ShadeRow } from "../getShadeLayoutFromInput";
import type { Input } from "../StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; rows: readonly ShadeRow[] };

/**
 * The installations under the bar of their site, each with the color of its
 * strip, and once per site whether they are proposed or installed.
 */
export function ShadeKeys({ input, frame, rows }: Readonly<Props>): ReactNode {
  const rooms = useKeyRooms({ input, rows });
  const { sites: cue, growth: last } = SHADE_CUES;
  return (
    <CueFadeIn {...{ frame, cue, last }} step="press">
      {rooms.map((room) => {
        const { id } = input.installations[room.index];
        return <ShadeKey key={id} {...{ input, room }} />;
      })}
    </CueFadeIn>
  );
}
