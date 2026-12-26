import { TokenDefinitions } from "../TokenDefinitions";
import { CODE_FOCUS_TOKENS } from "./codeFocusTokens";
import { CODE_WINDOW_TOKENS } from "./codeWindowTokens";
import { DATA_PIPELINE_TOKENS } from "./dataPipelineTokens";
import { DECISION_FORK_TOKENS } from "./decisionForkTokens";
import { NETWORK_GRAPH_TOKENS } from "./networkGraphTokens";
import { ORBITAL_SYSTEM_TOKENS } from "./orbitalSystemTokens";
import { OVERLAY_TOKENS } from "./overlayTokens";
import { PLEXUS_FIELD_TOKENS } from "./plexusFieldTokens";
import { PREDICATE_PUSHDOWN_TOKENS } from "./predicatePushdownTokens";
import { QUERY_CACHE_TOKENS } from "./queryCacheTokens";
import { RADIAL_NETWORK_TOKENS } from "./radialNetworkTokens";
import { SCENE_COMPONENT_TOKENS } from "./sceneComponentTokens";
import { SCHEMA_MAPPING_TOKENS } from "./schemaMappingTokens";
import { SHARED_GRAPHIC_TOKENS } from "./sharedGraphicTokens";
import { SOURCE_MERGE_TOKENS } from "./sourceMergeTokens";
import { STAGE_TOKENS } from "./stageTokens";
import { TRANSITION_TOKENS } from "./transitionTokens";

/**
 * Component tokens: `components.<Name>.defaultProps` in a theme, read by
 * themed shapes through Mantine `useProps` (via `useVideoProps`). A value is
 * a reference or a deliberate literal one-off. Each themed shape has one
 * entry here, merged from the shared, stage, overlay, transition, and
 * scene groups.
 */
export const COMPONENT_TOKENS = {
  ...SHARED_GRAPHIC_TOKENS,
  ...STAGE_TOKENS,
  ...OVERLAY_TOKENS,
  ...TRANSITION_TOKENS,
  ...SCENE_COMPONENT_TOKENS,
  /** Theme value for network graph. */
  NetworkGraph: NETWORK_GRAPH_TOKENS,
  /** Theme value for radial network. */
  RadialNetwork: RADIAL_NETWORK_TOKENS,
  /** Theme value for plexus field. */
  PlexusField: PLEXUS_FIELD_TOKENS,
  /** Theme value for orbital system. */
  OrbitalSystem: ORBITAL_SYSTEM_TOKENS,
  /** Theme value for data pipeline. */
  DataPipeline: DATA_PIPELINE_TOKENS,
  /** Theme value for predicate pushdown boundary. */
  PredicatePushdownBoundary: PREDICATE_PUSHDOWN_TOKENS,
  /** Theme value for code window. */
  CodeWindow: CODE_WINDOW_TOKENS,
  /** Theme value for code focus. */
  CodeFocus: CODE_FOCUS_TOKENS,
  /** Theme value for schema mapping. */
  SchemaMapping: SCHEMA_MAPPING_TOKENS,
  /** Theme value for query column cache growth. */
  QueryColumnCacheGrowth: QUERY_CACHE_TOKENS,
  /** Theme value for source merge. */
  SourceMerge: SOURCE_MERGE_TOKENS,
  /** Theme value for decision fork. */
  DecisionFork: DECISION_FORK_TOKENS,
  /** Theme value for progress bar. */
  ProgressBar: {
    height: TokenDefinitions.token({
      kind: "length",
      surface: "stage",
      unit: "px",
      min: 1,
      max: 16,
      step: 1,
      label: "Progress bar height",
      description:
        "Thickness of the beat progress bar along the bottom of the stage.",
    }),
    paint: TokenDefinitions.token({
      kind: "paint",
      surface: "stage",
      label: "Progress bar colour",
      description: "Colour and opacity of the beat progress bar.",
    }),
  },
} as const;
