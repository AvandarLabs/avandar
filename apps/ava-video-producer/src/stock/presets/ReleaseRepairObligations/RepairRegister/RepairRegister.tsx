import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { REGISTER_COLUMNS } from "../releaseLayout.constants";
import { getRegisterRowSize } from "./getRegisterRowSize";
import { getRegisterRowY } from "./getRegisterRowY";
import { RegisterRow } from "./RegisterRow";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReleaseScene } from "../useReleaseScene";
import type { ReactNode } from "react";

type Props = Pick<ReleaseScene, "followUps" | "markScale"> &
  Pick<Input, "issueMarks"> & {
    frame: number;
    accent: string;
  };

/** The list of what is still owed, by whom and until when. */
export function RepairRegister({
  followUps,
  ...shared
}: Readonly<Props>): ReactNode {
  const numRows = followUps.length;
  const { height, step } = getRegisterRowSize(numRows);
  const { fontSize } = useRoomyType({
    step,
    rooms: followUps.flatMap(({ issue }) => {
      return (["label", "owner", "dueLabel"] as const).map((field) => {
        const { width } = REGISTER_COLUMNS[field];
        return { text: issue[field], width, maxLines: 1, y: 0, bottom: 10 };
      });
    }),
  });
  return followUps.map((row, index) => {
    const y = getRegisterRowY({ index, numRows });
    return (
      <RegisterRow
        key={row.issue.id}
        {...shared}
        {...{ row, index, y, height, fontSize }}
      />
    );
  });
}
