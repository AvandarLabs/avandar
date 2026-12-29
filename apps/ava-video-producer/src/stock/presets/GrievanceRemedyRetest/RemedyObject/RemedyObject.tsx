import { LampObject } from "./LampObject";
import { LockerObject } from "./LockerObject";
import type { Input } from "../GrievanceRemedyRetest.schema";
import type { RemedyScene } from "../useRemedyScene";
import type { ReactNode } from "react";

type Props = Pick<RemedyScene, "object"> & {
  kind: Input["object"]["kind"];
  accent: string;
};

/** The object between the two people, seen from the front all along. */
export function RemedyObject({
  kind,
  object,
  accent,
}: Readonly<Props>): ReactNode {
  const { control } = object;
  return (
    <g
      data-remedy-object={kind}
      data-control={kind === "locker-latch" ? "handle" : "switch"}
      data-control-x={control.x}
      data-control-y={control.y}
    >
      {kind === "desk-lamp" ? (
        <LampObject object={object} accent={accent} />
      ) : (
        <LockerObject object={object} accent={accent} />
      )}
    </g>
  );
}
