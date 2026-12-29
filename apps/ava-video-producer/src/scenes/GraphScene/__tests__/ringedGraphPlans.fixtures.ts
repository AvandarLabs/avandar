/* The study of ringed packets with other cards, lines and packets. */
import { readPlan } from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import type { Storyboard } from "../../../storyboard/schema/schema";
import type { GraphSceneProps } from "../../scenes.types";

type GraphChange = (props: GraphSceneProps) => Partial<GraphSceneProps>;

/** The study with some of its graph changed, as the app would read it. */
export function makeGraphPlan(
  change: GraphChange,
  theme?: Readonly<Record<string, string>> | null,
): Storyboard {
  return readPlan({
    path: "vocabulary/graph-packets",
    change: (raw) => {
      const [shot] = raw.shots;
      const { theme: authored, ...rest } = shot;
      const colors = theme === undefined ? authored : (theme ?? undefined);
      return {
        ...raw,
        shots: [
          {
            ...rest,
            ...(colors ? { theme: colors } : {}),
            props: { ...shot.props, ...change(shot.props) },
          },
        ],
      };
    },
  });
}

/** Every edge of the study with one change applied to it. */
export function mapEdges(
  change: (
    edge: GraphSceneProps["edges"][number],
    index: number,
  ) => Partial<GraphSceneProps["edges"][number]>,
): GraphChange {
  return ({ edges }) => {
    return {
      edges: edges.map((edge, index) => {
        return { ...edge, ...change(edge, index) };
      }),
    };
  };
}

/** The cards listed the other way round. */
export const REVERSED_CARDS_PLAN = makeGraphPlan(({ nodes }) => {
  return { nodes: [...nodes].reverse() };
});

/** Every packet goes forward, and one line carries two at the same time. */
export const ALL_FORWARD_PLAN = makeGraphPlan(
  mapEdges(({ id, packets }) => {
    return id === "query"
      ? {
          packets: [
            { atFrame: 77, durationInFrames: 26 },
            { atFrame: 87, durationInFrames: 26 },
          ],
        }
      : { packets };
  }),
);

/** Three lines so close together that packets would touch. */
export const CLOSE_LINES_PLAN = makeGraphPlan(
  mapEdges(({ id, offset }) => {
    const offsets: Record<string, number> = {
      "rows-a": -0.15,
      "rows-b": 0,
      query: 0.15,
    };
    return { offset: offsets[id] ?? offset };
  }),
);

/** Two cards above each other, with a label on the upright line. */
export const STACKED_CARDS_PLAN = makeGraphPlan(() => {
  return {
    nodes: [
      { id: "workspace", label: "Workspace", x: 0.5, y: 0 },
      { id: "dashboard", label: "Dashboard", x: 0.5, y: 1 },
    ],
    edges: [
      {
        id: "publish",
        from: "workspace",
        to: "dashboard",
        label: "publishes",
        packets: [{ atFrame: 143, durationInFrames: 23 }],
      },
    ],
  };
});
