/** A dashboard the agent may add a block to. */
export type AgentDashboardCandidate = Readonly<{
  id: string;
  name: string;
  /** Charts on it, when known, so a picker can tell two names apart. */
  chartCount?: number;
  /** When it was last saved, when known. */
  updatedAt?: string;
}>;

/** Where a block goes: the open editor, a card, or nowhere and why. */
export type AgentDashboardTarget =
  | { kind: "editor"; dashboardId: string }
  | { kind: "card"; candidates: readonly AgentDashboardCandidate[] }
  | { kind: "no_current" }
  | { kind: "not_found" };

/** What resolving a name needs from the page and the workspace. */
export type ResolveAgentDashboardTargetOptions = Readonly<{
  /** The name as the model wrote it, placeholders already restored. */
  requested: string;
  /** The dashboard the mounted editor shows, if any. */
  openEditorDashboardId: string | undefined;
  /** The dashboard the page shows, in the editor or a preview. */
  pageDashboard: AgentDashboardCandidate | undefined;
  /** Mentioned, then attached, dashboards. */
  contextDashboards: readonly AgentDashboardCandidate[];
  /** Every dashboard in the workspace. Called only when needed. */
  loadWorkspaceDashboards: () => Promise<readonly AgentDashboardCandidate[]>;
  canEdit: (dashboardId: string) => Promise<boolean>;
  /**
   * Resolves a scoped opaque hosted alias (`Dashboard #1`, ...) to its local
   * dashboard ID before name matching.
   */
  resolveDashboardAlias?: (normalizedAlias: string) => string | undefined;
  /** Stored aliases requiring confirmation on a hosted initial ask. */
  shadowedAliases?: ReadonlySet<string>;
}>;

type TierLoader = () => Promise<readonly AgentDashboardCandidate[]>;

const CURRENT_DASHBOARD = "current";
const OPAQUE_DASHBOARD_ALIAS = /^\[\s*dashboard\s+(\d+)\s*\]$/i;

function _normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** The forms a requested name matches: as written, and without "dashboard". */
function _requestedForms(requested: string): ReadonlySet<string> {
  const unquoted = requested.trim().replace(/^["'“”]+|["'“”]+$/g, "");
  const normalized = _normalizeName(unquoted);
  const withoutWord = normalized.replace(/\s+dashboard$/, "");
  return new Set([normalized, withoutWord].filter(Boolean));
}

function _isRetiredMarkerForm(form: string): boolean {
  return /^\[\s*(?:earlier\s+dashboard|dashboard)\s*\]$/i.test(form);
}

/** Each dashboard once, in first-seen order. */
function _uniqueById(
  candidates: readonly AgentDashboardCandidate[],
): AgentDashboardCandidate[] {
  const byId = new Map(
    candidates.map((candidate) => {
      return [candidate.id, candidate] as const;
    }),
  );
  return [...byId.values()];
}

async function _editable({
  candidates,
  canEdit,
}: Readonly<{
  candidates: readonly AgentDashboardCandidate[];
  canEdit: (dashboardId: string) => Promise<boolean>;
}>): Promise<AgentDashboardCandidate[]> {
  const checks = await Promise.all(
    candidates.map((candidate) => {
      return canEdit(candidate.id);
    }),
  );
  return candidates.filter((_candidate, index) => {
    return checks[index] === true;
  });
}

/** The editable matches of the first tier that has any. */
async function _firstEditableMatch({
  tiers,
  forms,
  canEdit,
}: Readonly<{
  tiers: readonly TierLoader[];
  forms: ReadonlySet<string>;
  canEdit: (dashboardId: string) => Promise<boolean>;
}>): Promise<AgentDashboardCandidate[]> {
  const [loadTier, ...laterTiers] = tiers;
  if (!loadTier) {
    return [];
  }
  const matches = _uniqueById(
    (await loadTier()).filter((candidate) => {
      return forms.has(_normalizeName(candidate.name));
    }),
  );
  const editable = await _editable({ candidates: matches, canEdit });
  return editable.length > 0
    ? editable
    : _firstEditableMatch({ tiers: laterTiers, forms, canEdit });
}

async function _resolveCurrent(
  options: ResolveAgentDashboardTargetOptions,
): Promise<AgentDashboardTarget> {
  if (options.openEditorDashboardId) {
    return { kind: "editor", dashboardId: options.openEditorDashboardId };
  }
  const page = options.pageDashboard;
  return page && (await options.canEdit(page.id))
    ? { kind: "card", candidates: [page] }
    : { kind: "no_current" };
}

async function _findAliasCandidates(options: {
  resolveOptions: ResolveAgentDashboardTargetOptions;
  dashboardId: string;
  forms: ReadonlySet<string>;
}): Promise<{
  aliasTarget: AgentDashboardCandidate | undefined;
  literalMatches: AgentDashboardCandidate[];
}> {
  const { resolveOptions, dashboardId, forms } = options;
  const candidates = [
    ...(resolveOptions.pageDashboard ? [resolveOptions.pageDashboard] : []),
    ...resolveOptions.contextDashboards,
    ...(await resolveOptions.loadWorkspaceDashboards()),
  ];
  const aliasTarget = candidates.find((candidate) => {
    return candidate.id === dashboardId;
  });
  const literalMatches = await _editable({
    candidates: _uniqueById(
      candidates.filter((candidate) => {
        return (
          candidate.id !== dashboardId &&
          forms.has(_normalizeName(candidate.name))
        );
      }),
    ),
    canEdit: resolveOptions.canEdit,
  });
  return { aliasTarget, literalMatches };
}

async function _resolveOpaqueAlias(options: {
  resolveOptions: ResolveAgentDashboardTargetOptions;
  normalized: string;
  forms: ReadonlySet<string>;
}): Promise<AgentDashboardTarget> {
  const { resolveOptions, normalized, forms } = options;
  const dashboardId = resolveOptions.resolveDashboardAlias?.(normalized);
  if (!dashboardId || !(await resolveOptions.canEdit(dashboardId))) {
    return { kind: "not_found" };
  }
  const { aliasTarget, literalMatches } = await _findAliasCandidates({
    resolveOptions,
    dashboardId,
    forms,
  });
  if (
    literalMatches.length > 0 ||
    resolveOptions.shadowedAliases?.has(normalized)
  ) {
    return aliasTarget
      ? { kind: "card", candidates: [aliasTarget, ...literalMatches] }
      : { kind: "not_found" };
  }
  if (dashboardId === resolveOptions.openEditorDashboardId) {
    return { kind: "editor", dashboardId };
  }
  return aliasTarget
    ? { kind: "card", candidates: [aliasTarget] }
    : { kind: "not_found" };
}

async function _resolveNamedTarget(options: {
  resolveOptions: ResolveAgentDashboardTargetOptions;
  forms: ReadonlySet<string>;
}): Promise<AgentDashboardTarget> {
  const { resolveOptions, forms } = options;
  const tiers: TierLoader[] = [
    async () => {
      return resolveOptions.pageDashboard ? [resolveOptions.pageDashboard] : [];
    },
    async () => {
      return resolveOptions.contextDashboards;
    },
    resolveOptions.loadWorkspaceDashboards,
  ];
  const editable = await _firstEditableMatch({
    tiers,
    forms,
    canEdit: resolveOptions.canEdit,
  });
  const [onlyMatch, ...otherMatches] = editable;
  if (!onlyMatch) {
    return { kind: "not_found" };
  }
  return otherMatches.length === 0 &&
    onlyMatch.id === resolveOptions.openEditorDashboardId
    ? { kind: "editor", dashboardId: onlyMatch.id }
    : { kind: "card", candidates: editable };
}

/**
 * Where a block the agent named goes. `"current"` is the open editor, else
 * the page's dashboard. Scoped opaque references (`<dashboard 1>`, ...)
 * resolve by local identity against active references when a hosted resolver
 * is supplied, and unknown/retired references fail closed. Otherwise a name is
 * matched in tiers (the page, then mentions and the tray, then the workspace)
 * and the first tier with a dashboard the user can edit wins.
 */
export async function resolveAgentDashboardTarget(
  options: ResolveAgentDashboardTargetOptions,
): Promise<AgentDashboardTarget> {
  const forms = _requestedForms(options.requested);
  const normalized = [...forms][0] ?? "";
  if (options.resolveDashboardAlias && [...forms].some(_isRetiredMarkerForm)) {
    return { kind: "not_found" };
  }
  if (normalized === CURRENT_DASHBOARD) {
    return _resolveCurrent(options);
  }
  // Any form may be the alias, since a request can add the word "dashboard".
  const opaqueForm = options.resolveDashboardAlias
    ? [...forms].find((form) => {
        return OPAQUE_DASHBOARD_ALIAS.test(form);
      })
    : undefined;
  if (opaqueForm) {
    return _resolveOpaqueAlias({
      resolveOptions: options,
      normalized: `[dashboard ${Number(opaqueForm.match(OPAQUE_DASHBOARD_ALIAS)?.[1])}]`,
      forms,
    });
  }
  return _resolveNamedTarget({ resolveOptions: options, forms });
}
