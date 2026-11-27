import { SceneLabel } from "./SceneLabel";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ReactNode } from "react";

type Props = {
  input?: Input;
};

/** Destination captions identify the three simultaneous accounting regions. */
export function SessionHeadings({ input }: Readonly<Props> = {}): ReactNode {
  return (
    <g>
      <SceneLabel slotId="sceneLabel" text={input?.sceneLabel} />
      <SceneLabel slotId="copy.opening" text={input?.copy.opening} />
      <SceneLabel slotId="copy.administered" text={input?.copy.administered} />
      <SceneLabel slotId="copy.remaining" text={input?.copy.remaining} />
      <SceneLabel slotId="copy.discarded" text={input?.copy.discarded} />
    </g>
  );
}
