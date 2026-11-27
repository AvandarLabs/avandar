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
  const isPair = props.layout === "pair" && Boolean(props.pair);
  const hasHeadline = Boolean(props.headlines?.length || isPair);
  const hasSubtitle = Boolean(
    props.headlines?.some((item) => {
      return Boolean(item.subtitle);
    }),
  );
  const hasPairStat = Boolean(
    isPair &&
    props.pair?.some((column) => {
      return Boolean(column.stat);
    }),
  );
  return [
    ...(hasHeadline ? (["windowHeadline"] as const) : []),
    ...(hasSubtitle ? (["windowSubtitle"] as const) : []),
    ...(hasPairStat || props.footnote ? (["sceneBody"] as const) : []),
  ];
}

function _getBrandLockupRoles(
  shot: Extract<Shot, { scene: "brand-lockup" }>,
): StageRoleName[] {
  const { props } = shot;
  return [
    ...(props.wordmark ? (["wordmark"] as const) : []),
    ...(props.cta?.url ? (["badge"] as const) : []),
    ...(props.cta?.command ? (["command"] as const) : []),
    ...(props.cta?.subtitle || props.cta?.badge
      ? (["sceneBody"] as const)
      : []),
  ];
}

function _getMediaRoles(
  shot: Extract<Shot, { scene: "media" }>,
): StageRoleName[] {
  return [
    ...(shot.props.title || shot.props.kicker ? (["cardTitle"] as const) : []),
    ...(shot.props.callouts?.length ? (["caption"] as const) : []),
  ];
}

type LabeledLink = { label?: string };

function _hasLabeledLink(items: readonly LabeledLink[]): boolean {
  return items.some((item) => {
    return Boolean(item.label);
  });
}

function _getBarComparisonRoles(
  shot: Extract<Shot, { scene: "bar-comparison" }>,
): StageRoleName[] {
  const hasCaption = shot.props.panels.some((panel) => {
    return Boolean(panel.caption);
  });
  return [
    "barLabel",
    "heroFigure",
    ...(shot.props.footnote || hasCaption ? (["sceneBody"] as const) : []),
  ];
}

function _getHeaderSceneRoles(
  shot: Extract<
    Shot,
    {
      scene: "graph" | "flowchart" | "metric" | "typography" | "bar-comparison";
    }
  >,
): StageRoleName[] {
  const header = getHeaderStageRolesFromProps(shot.props);
  const body = match(shot)
    .with({ scene: "graph" }, (matched): StageRoleName[] => {
      return [
        "cardTitle",
        ...(_hasLabeledLink(matched.props.edges)
          ? (["sceneBody"] as const)
          : []),
      ];
    })
    .with({ scene: "flowchart" }, (matched): StageRoleName[] => {
      return [
        "cardTitle",
        ...(_hasLabeledLink(matched.props.connectors)
          ? (["sceneBody"] as const)
          : []),
      ];
    })
    .with({ scene: "metric" }, (matched): StageRoleName[] => {
      return [
        "figure",
        "caption",
        ...(matched.props.unit || matched.props.detail
          ? (["sceneBody"] as const)
          : []),
      ];
    })
    .with({ scene: "typography" }, (matched): StageRoleName[] => {
      return [matched.props.size === "caption" ? "sceneBody" : "sceneHeading"];
    })
    .with({ scene: "bar-comparison" }, _getBarComparisonRoles)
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
    .with({ scene: "media" }, _getMediaRoles)
    .with(
      { scene: "graph" },
      { scene: "flowchart" },
      { scene: "metric" },
      { scene: "typography" },
      { scene: "bar-comparison" },
      _getHeaderSceneRoles,
    )
    .exhaustive();
}
