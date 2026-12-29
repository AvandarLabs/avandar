import { ContentComparison } from "./ContentComparison";
import { DriftHeadings } from "./DriftHeadings";
import { SIDES } from "./driftLayout.constants";
import { PageNumber } from "./PageNumber/PageNumber";
import { RegionNames } from "./RegionNames/RegionNames";
import { RegionPage } from "./RegionPage";
import { SetupFadeIn } from "./SetupFadeIn";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";
/** Exact saved locator and authored current comparison content. */
export type Props = GraphicProps & { input: Input };

/** Reopens a region at its saved place and asks if its content is the same. */
export function DocumentRegionDriftCheck({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <DriftHeadings {...{ input, frame }} />
      <SetupFadeIn frame={frame}>
        {SIDES.map((side) => {
          return <RegionPage key={side} {...{ input, frame, side }} />;
        })}
      </SetupFadeIn>
      <PageNumber {...{ input, frame }} />
      <RegionNames {...{ input, frame }} />
      <ContentComparison {...{ input, frame, accent }} />
    </g>
  );
}
