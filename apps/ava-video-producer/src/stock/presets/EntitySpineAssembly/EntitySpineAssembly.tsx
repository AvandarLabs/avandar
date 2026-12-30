import { prop } from "@avandar/utils";
import { EntitySpineAssemblyLabels } from "./EntitySpineAssemblyLabels";
import { EntitySpineRows } from "./EntitySpineRows";
import { getSpineGroupsFromInput } from "./getSpineGroupsFromInput";
import { SpineCopies } from "./SpineCopies";
import { SpineFieldHeading } from "./SpineFieldHeading";
import { SpineObservation } from "./SpineObservation";
import { SpineOperand } from "./SpineOperand";
import { SpineSum } from "./SpineSum";
import { useSpineTypes } from "./useSpineTypes";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./EntitySpineAssembly.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };

/** The records of each place add up in its one row, or none are recorded. */
export function EntitySpineAssembly({
  frame,
  input: { copy, entities, field, observations, showSourceRows },
  accent,
}: Readonly<Props>): ReactNode {
  const groups = getSpineGroupsFromInput({ entities, observations });
  const { missingLabel } = field;
  const types = useSpineTypes({ groups, missingLabel });
  // Copies on their way would run into a row that counts in the same space.
  const hasSource = showSourceRows && !groups.some(prop("isCounted"));
  return (
    <g>
      <EntitySpineAssemblyLabels {...{ copy, frame }} />
      <SpineFieldHeading field={field} />
      {showSourceRows
        ? groups.flatMap(prop("records")).map((record) => {
            return (
              <SpineObservation
                key={record.id}
                {...{ record, frame, accent }}
                type={types.copy}
              />
            );
          })
        : undefined}
      <EntitySpineRows
        {...{ entities, missingLabel, groups, frame, accent }}
        valueType={types.value}
      />
      {groups.map((group) => {
        const parts = { group, frame, accent, type: types.copy };
        return (
          <g key={group.entityId}>
            {group.isCounted ? (
              <SpineOperand {...parts} />
            ) : (
              <SpineCopies {...parts} hasSource={hasSource} />
            )}
            <SpineSum {...parts} type={types.value} />
          </g>
        );
      })}
    </g>
  );
}
