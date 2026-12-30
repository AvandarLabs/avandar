import { CarbonAccounting } from "./CarbonAccounting/CarbonAccounting";
import { CarbonHeader } from "./CarbonHeader";
import { CarbonPhysical } from "./CarbonPhysical/CarbonPhysical";
import { DEFAULT_INPUT } from "./CarbonStorageAccounting.fixtures";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A captured batch splits at a valve into what returns to the air and what is
 * stored. The account beside it takes the operations off what is stored, in
 * its own unit.
 */
export function CarbonStorageAccounting({
  input = DEFAULT_INPUT,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <CarbonHeader input={input} />
      <CarbonPhysical {...{ input, frame, accent }} />
      <CarbonAccounting {...{ input, frame }} />
    </g>
  );
}
