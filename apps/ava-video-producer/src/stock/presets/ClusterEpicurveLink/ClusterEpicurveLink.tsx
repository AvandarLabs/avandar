import { useMemo } from "react";
import { CaseHistogram } from "./CaseHistogram/CaseHistogram";
import { CaseMap } from "./CaseMap/CaseMap";
import { CaseRoster } from "./CaseRoster";
import { ChosenDay } from "./ChosenDay/ChosenDay";
import { ClusterHeadings } from "./ClusterHeadings";
import { makeClusterSceneFromInput } from "./clusterScene/makeClusterSceneFromInput";
import { ClusterTotals } from "./ClusterTotals/ClusterTotals";
import { IdentityGuides } from "./IdentityGuides/IdentityGuides";
import { useCaseLight } from "./useCaseLight";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ClusterEpicurveLink.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * The same cases on a map and in a chart of days. Each investigated case is
 * found in both at once. Then the cases of a chosen day are, whether they are
 * investigated or not. No case ever moves or is drawn twice in one view.
 */
export function ClusterEpicurveLink({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const scene = useMemo(() => {
    return makeClusterSceneFromInput(input);
  }, [input]);
  const getLight = useCaseLight({ links: scene.links, frame });
  const { cases, investigationCaseIds, copy } = input;
  return (
    <g
      data-investigation-count={investigationCaseIds.length}
      data-total-cases={cases.length}
    >
      <ClusterHeadings copy={copy} />
      <CaseMap {...{ cases, scene, getLight, frame, accent }} />
      <CaseHistogram {...{ input, frame, accent }} chart={scene.chart} />
      <IdentityGuides {...{ scene, frame, accent }} />
      <CaseRoster cases={cases} />
      <ChosenDay {...{ input, scene, frame }} />
      <ClusterTotals {...{ input, frame, accent }} />
    </g>
  );
}
