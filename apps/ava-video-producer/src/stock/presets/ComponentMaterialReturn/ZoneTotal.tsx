import { Motion } from "../../../motion";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMassText } from "./materialTextHelpers";
import { SceneLabel } from "./SceneLabel";
import type {
  MaterialBoard,
  MaterialZoneName,
} from "./getMaterialBoardFromInput";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";

type Props = {
  board: MaterialBoard;
  zone: MaterialZoneName;
  frame: number;
  /** The mass that lies there now, and since when. */
  massKg: number;
  cue: number;
  /** Whether it takes the place of an earlier total. */
  isUpdate: boolean;
  unit: string;
  type: MaterialType;
};

/** The most frames a total takes to stand out after a contact. */
const RISE = 6;

/** The mass that lies in one zone, which stands out when it changes. */
export function ZoneTotal({
  board,
  zone,
  frame,
  massKg,
  cue,
  isUpdate,
  unit,
  type,
}: Readonly<Props>): ReactNode {
  const { chip, reveal } = GraphicThemeHooks.useGraphicMotion();
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const progress = getCueProgress({
    frame,
    cue,
    frames: chip,
    last: cue + RISE,
    easing: reveal.easing,
  });
  const opacity = Motion.mix({
    t: cue === 0 ? 1 : progress,
    from: isUpdate ? alpha.dimmed : 0,
    to: 1,
  });
  return (
    <g data-mass-total={zone} opacity={opacity}>
      <SceneLabel
        text={getMassText({ massKg, unit })}
        fit={{ slotId: `quantities.${zone}`, fieldPath: ["copy", "unit"] }}
        x={board.middles[zone]}
        y={type.totalY}
        width={board.wordWidth}
        maxLines={3}
        bottom={type.totalBottom}
        anchor="middle"
        type={type.total}
      />
    </g>
  );
}
