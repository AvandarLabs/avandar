import { AccountRecord } from "./AccountRecord/AccountRecord";
import { AccountStage } from "./AccountStage/AccountStage";
import { PlacedWords } from "./PlacedWords";
import { useAttributionType } from "./useAttributionType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ActorAttributionSplit.schema";
import type { ReactNode } from "react";

/** Frame-driven account-attribution scene. */
export type Props = GraphicProps & { input: Input };

/** Keeps historical shared-account records intact after account separation. */
export function ActorAttributionSplit({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const type = useAttributionType(input);
  const scene = { frame, input, accent, type };
  return (
    <g>
      <PlacedWords field="example" copy={input.copy} type={type.note} />
      <AccountStage {...scene} />
      <AccountRecord {...scene} />
    </g>
  );
}
