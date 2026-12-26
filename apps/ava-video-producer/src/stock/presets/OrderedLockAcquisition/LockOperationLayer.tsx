import { LockOperation } from "./LockOperation";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** Each authored operation keeps its original identity and index. */
export function LockOperationLayer({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return input.operations.map((operation, index) => {
    return (
      <LockOperation
        key={operation.id}
        frame={frame}
        input={input}
        operation={operation}
        index={index}
        accent={accent}
      />
    );
  });
}
