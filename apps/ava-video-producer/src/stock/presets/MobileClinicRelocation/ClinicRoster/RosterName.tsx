import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { useClinicLabel } from "../ClinicText/useClinicLabel";
import {
  getMiddleBaseline,
  getRosterNameRoom,
  type RosterNamePlace,
} from "./rosterNameRoomHelpers";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  place: RosterNamePlace;
  /** The size of all names in the same column. */
  fontSize: FitTextSize;
};

/** The name of a slot or a person, in the middle of its row. */
export function RosterName({ place, fontSize }: Readonly<Props>): ReactNode {
  const fitted = useClinicLabel(getRosterNameRoom({ ...place, fontSize }));
  const { x, y } = place;
  const middle = getMiddleBaseline({ y, fontSize });
  const rise = fitted ? getLastBaselineRise(fitted) : 0;
  return (
    <PaintedFitText fitted={fitted} position={{ x, y: middle - rise / 2 }} />
  );
}
