/** One saved map that a dashboard chat turn may offer or place. */
export type DashboardMapSummary = {
  readonly id: string;
  readonly name: string;
  readonly datasetIds: readonly string[];
};

/** Canonical Maps link preselecting one readable dataset. */
export type DashboardMapLink = {
  readonly datasetId: string;
  readonly href: string;
};

/**
 * Workspace-scoped saved map metadata and dataset creation links supplied to
 * chat prompts and server-side block validation.
 */
export type DashboardMapContext = {
  readonly status: "available" | "unavailable";
  readonly maps: readonly DashboardMapSummary[];
  readonly links: readonly DashboardMapLink[];
};

/**
 * One saved map row as loaded from the maps query, with raw layer config.
 * Use it when projecting readable maps for chat, for example before dropping
 * layer configs the prompt does not need.
 */
export type DashboardMapRow = {
  readonly id: string;
  readonly name: string;
  readonly layers: unknown;
};

/**
 * Compact saved-map projection with id, name, and referenced dataset ids.
 * Use it when joining a map catalog with readable datasets, for example
 * before building the chat map context.
 */
export type ProjectedDashboardMapRow = {
  readonly id: string;
  readonly name: string;
  readonly datasetIds: readonly string[];
};

/**
 * Prompt text plus the effective map status and allowlist after budgeting.
 * Use it when a chat turn needs both the `<dashboard_maps>` section and the
 * map ids the model may place.
 */
export type DashboardMapPromptSection = {
  readonly text: string;
  readonly status: "available" | "unavailable";
  readonly allowedMapIds: ReadonlySet<string> | undefined;
};
