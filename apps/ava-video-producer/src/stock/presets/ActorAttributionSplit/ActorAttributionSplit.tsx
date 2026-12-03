import { AttributionContent } from "./AttributionContent";
import { AttributionTextSlots } from "./AttributionTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ActorAttributionSplit.schema";
import type { ReactNode } from "react";
/** Frame-driven account-attribution scene. */
export type Props = GraphicProps & { input: Input };

/** Keeps historical shared-account records intact after account separation. */
export function ActorAttributionSplit(props: Readonly<Props>): ReactNode {
  return (
    <AttributionTextSlots input={props.input}>
      <AttributionContent {...props} />
    </AttributionTextSlots>
  );
}
