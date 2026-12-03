import { ObjectGlyph } from "../../primitives/ObjectGlyph/ObjectGlyph";
import { OverlapCheckedRawText } from "./OverlapCheckedRawText";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ContactWindowOverlap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/** A shared place and explicit people count contextualize the time ribbons. */
export function OverlapSetting({ accent }: Readonly<Props>): ReactNode {
  return (
    <g>
      <SceneLabel slotId="sceneLabel" />
      <ObjectGlyph kind="building" x={480} y={65} size={44} color={accent} />
      <SceneLabel slotId="axis.venueLabel" />
      <SceneLabel slotId="copy.denominator" />
      <OverlapCheckedRawText slotId="records.count" roleName="label" />
    </g>
  );
}
