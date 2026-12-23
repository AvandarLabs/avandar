import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMergePointAtProgress, makeMergeCurveSamples } from "./mergeTravel";
import { SourceContact } from "./SourceContact";
import { SourceFront } from "./SourceFront";
import type { SourceTravelGeometry } from "./useSourceTravel";
import type { ReactNode } from "react";

type Props = Readonly<{
  index: number;
  frame: number;
  color: string;
  showPackets: boolean;
  travel: SourceTravelGeometry;
}>;

/**
 * The bright front traveling one source edge, its dot when packets are on,
 * and the arrived port it leaves behind. Front and dot share one sampler.
 */
export function SourceTravel({
  index,
  frame,
  color,
  showPackets,
  travel,
}: Props): ReactNode {
  const edge = GraphicThemeHooks.useGraphicProps({
    name: "Edge",
    props: { color },
  });
  const samples = makeMergeCurveSamples({
    from: travel.from,
    to: travel.port,
    tension: edge.curveTension,
  });
  const tip = getMergePointAtProgress({
    samples,
    progress: travel.progress,
  });
  return (
    <>
      <SourceFront
        index={index}
        frame={frame}
        color={color}
        samples={samples}
        progress={travel.progress}
      />
      <SourceContact
        index={index}
        frame={frame}
        color={color}
        showPackets={showPackets}
        tip={tip}
        port={travel.port}
        contact={travel.contact}
      />
    </>
  );
}
