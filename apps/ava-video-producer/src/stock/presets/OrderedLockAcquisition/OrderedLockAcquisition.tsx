import { prop } from "@avandar/utils";
import { LockKeys } from "./LockKeys";
import { LockOperation } from "./LockOperation";
import { LockReaches } from "./LockReaches";
import { LockTray } from "./LockTray";
import { LockWords } from "./LockWords";
import { useLockLabelTypes } from "./useLockLabelTypes";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };

/** Two operations agree on one order, and then take both keys in turn. */
export function OrderedLockAcquisition({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { copy, operations, resources } = input;
  const types = useLockLabelTypes({ operations, resources });
  return (
    <g data-canonical-order={resources.map(prop("id")).join(",")}>
      <LockWords {...{ copy, frame }} />
      {resources.map((resource, index) => {
        return (
          <LockTray
            key={resource.id}
            {...{ resource, index }}
            type={types.tray}
          />
        );
      })}
      <LockReaches {...{ operations, resources, frame }} />
      {operations.map(({ id }, index) => {
        return (
          <LockOperation key={id} {...{ input, frame, index, types, accent }} />
        );
      })}
      <LockKeys {...{ input, frame, accent }} />
    </g>
  );
}
