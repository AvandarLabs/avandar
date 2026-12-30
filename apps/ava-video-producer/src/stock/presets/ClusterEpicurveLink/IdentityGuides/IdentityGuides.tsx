import { IdentityGuide } from "./IdentityGuide";
import type { ClusterScene } from "../clusterScene/makeClusterSceneFromInput";
import type { ReactNode } from "react";

type Props = {
  scene: Pick<ClusterScene, "links" | "guides">;
  frame: number;
  accent: string;
};

/** The lines of the cases that are told on this frame. */
export function IdentityGuides({
  scene: { links, guides },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {links.map((link) => {
        const points = guides.get(link.id);
        return points ? (
          <IdentityGuide key={link.id} {...{ link, points, frame, accent }} />
        ) : undefined;
      })}
    </g>
  );
}
