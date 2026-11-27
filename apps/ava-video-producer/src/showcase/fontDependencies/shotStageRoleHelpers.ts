/**
 * Pure stage role lookup for non-stock, non-continuity storyboard shot scenes.
 */
import { match } from "ts-pattern";
import type { Shot } from "../../storyboard/schema/schema";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";

/** Stage semantic text role key name. */
export type StageRoleName = keyof ResolvedVideoSemantic["text"]["stage"];

/** Stage roles painted by `SceneShell` when a shot has a title or kicker. */
export function getHeaderStageRolesFromProps(
  props: Readonly<{ title?: string; kicker?: string }>,
): StageRoleName[] {
  return [
    ...(props.title ? (["sceneHeading"] as const) : []),
    ...(props.kicker ? (["sceneBody"] as const) : []),
  ];
}

function _getTiltedWindowRoles(
  shot: Extract<Shot, { scene: "tilted-window" }>,
): StageRoleName[] {
  const { props } = shot;
  const hasHeadline = Boolean(
    props.headlines?.length || props.pair || props.badge,
  );
  const hasSubtitle = Boolean(
    props.headlines?.some((item) => {
      return Boolean(item.subtitle);
    }),
  );
  return [
    ...(hasHeadline ? (["windowHeadline"] as const) : []),
    ...(hasSubtitle ? (["windowSubtitle"] as const) : []),
    ...(props.pair || props.footnote ? (["sceneBody"] as const) : []),
  ];
}

function _getBrandLockupRoles(
  shot: Extract<Shot, { scene: "brand-lockup" }>,
): StageRoleName[] {
  const { props } = shot;
  return [
    ...(props.wordmark ? (["wordmark"] as const) : []),
    ...(props.cta?.url || props.cta?.badge ? (["badge"] as const) : []),
    ...(props.cta?.command ? (["command"] as const) : []),
    ...(props.cta?.subtitle || props.cta?.badge
      ? (["sceneBody"] as const)
      : []),
  ];
}

function _getMetricOrMediaRoles(
  shot: Extract<Shot, { scene: "metric" | "media" }>,
): StageRoleName[] {
  if (shot.scene === "metric") {
    return [
      "figure",
      "caption",
      ...(shot.props.unit || shot.props.detail ? (["sceneBody"] as const) : []),
    ];
  }
  return [
    "cardTitle",
    ...(shot.props.callouts?.length ? (["caption"] as const) : []),
  ];
}

function _getHeaderSceneRoles(
  shot: Extract<
    Shot,
    {
      scene:
        | "graph"
        | "flowchart"
        | "metric"
        | "typography"
        | "media"
        | "bar-comparison";
    }
  >,
): StageRoleName[] {
  const header = getHeaderStageRolesFromProps(shot.props);
  const body = match(shot)
    .with({ scene: "graph" }, { scene: "flowchart" }, (): StageRoleName[] => {
      return ["cardTitle", "sceneBody"];
    })
    .with({ scene: "metric" }, { scene: "media" }, _getMetricOrMediaRoles)
    .with({ scene: "typography" }, (matched): StageRoleName[] => {
      return [matched.props.size === "caption" ? "sceneBody" : "sceneHeading"];
    })
    .with({ scene: "bar-comparison" }, (): StageRoleName[] => {
      return ["barLabel", "heroFigure", "sceneBody"];
    })
    .exhaustive();
  return [...header, ...body];
}

/** Maps a static stage shot to the semantic stage text roles it paints. */
export function getStaticStageRolesFromShot(
  shot: Exclude<Shot, { scene: "continuity" | "stock" }>,
): StageRoleName[] {
  return match(shot)
    .with({ scene: "avandar" }, (): StageRoleName[] => {
      return [];
    })
    .with({ scene: "title" }, (): StageRoleName[] => {
      return ["title", "kicker"];
    })
    .with({ scene: "tilted-window" }, _getTiltedWindowRoles)
    .with({ scene: "brand-lockup" }, _getBrandLockupRoles)
    .with(
      { scene: "graph" },
      { scene: "flowchart" },
      { scene: "metric" },
      { scene: "typography" },
      { scene: "media" },
      { scene: "bar-comparison" },
      _getHeaderSceneRoles,
    )
    .exhaustive();
}
