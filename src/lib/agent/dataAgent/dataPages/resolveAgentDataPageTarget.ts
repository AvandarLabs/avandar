/** A data page the agent may add a block to. */
export type AgentDataPageCandidate = Readonly<{
  id: string;
  name: string;
  /** Charts on it, when known, so a picker can tell two names apart. */
  chartCount?: number;
  /** When it was last saved, when known. */
  updatedAt?: string;
}>;

/** Where a block goes: the open editor, a card, or nowhere and why. */
export type AgentDataPageTarget =
  | { kind: "editor"; dataPageId: string }
  | { kind: "card"; candidates: readonly AgentDataPageCandidate[] }
  | { kind: "no_current" }
  | { kind: "not_found" };

/** What resolving a name needs from the page and the workspace. */
export type ResolveAgentDataPageTargetOptions = Readonly<{
  /** The name as the model wrote it, placeholders already restored. */
  requested: string;
  /** The data page the mounted editor shows, if any. */
  openEditorDataPageId: string | undefined;
  /** The data page the page shows, in the editor or a preview. */
  pageDataPage: AgentDataPageCandidate | undefined;
  /** Mentioned, then attached, data pages. */
  contextDataPages: readonly AgentDataPageCandidate[];
  /** Every data page in the workspace. Called only when needed. */
  loadWorkspaceDataPages: () => Promise<readonly AgentDataPageCandidate[]>;
  canEdit: (dataPageId: string) => Promise<boolean>;
}>;

type TierLoader = () => Promise<readonly AgentDataPageCandidate[]>;

const CURRENT_DATA_PAGE = "current";

function _normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * The forms a requested name matches: as written, and without a last word that
 * only says what kind of page it is, so `Sales dashboard` also matches `Sales`.
 */
function _requestedForms(requested: string): ReadonlySet<string> {
  const unquoted = requested.trim().replace(/^["'“”]+|["'“”]+$/g, "");
  const normalized = _normalizeName(unquoted);
  const withoutWord = normalized.replace(/\s+dashboard$/, "");
  return new Set([normalized, withoutWord].filter(Boolean));
}

/** Each data page once, in first-seen order. */
function _uniqueById(
  candidates: readonly AgentDataPageCandidate[],
): AgentDataPageCandidate[] {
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
  candidates: readonly AgentDataPageCandidate[];
  canEdit: (dataPageId: string) => Promise<boolean>;
}>): Promise<AgentDataPageCandidate[]> {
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
  canEdit: (dataPageId: string) => Promise<boolean>;
}>): Promise<AgentDataPageCandidate[]> {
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
  options: ResolveAgentDataPageTargetOptions,
): Promise<AgentDataPageTarget> {
  if (options.openEditorDataPageId) {
    return { kind: "editor", dataPageId: options.openEditorDataPageId };
  }
  const page = options.pageDataPage;
  return page && (await options.canEdit(page.id))
    ? { kind: "card", candidates: [page] }
    : { kind: "no_current" };
}

/**
 * Where a block the agent named goes. `"current"` is the open editor, else
 * the page's data page. A name is matched in tiers (the page, then mentions
 * and the tray, then the workspace) and the first tier with a data page the
 * user can edit wins. One match open in the editor goes there. Anything
 * else becomes a card, with a picker when several share the name.
 */
export async function resolveAgentDataPageTarget(
  options: ResolveAgentDataPageTargetOptions,
): Promise<AgentDataPageTarget> {
  if (_normalizeName(options.requested) === CURRENT_DATA_PAGE) {
    return _resolveCurrent(options);
  }
  const tiers: TierLoader[] = [
    async () => {
      return options.pageDataPage ? [options.pageDataPage] : [];
    },
    async () => {
      return options.contextDataPages;
    },
    options.loadWorkspaceDataPages,
  ];
  const editable = await _firstEditableMatch({
    tiers,
    forms: _requestedForms(options.requested),
    canEdit: options.canEdit,
  });
  const [onlyMatch, ...otherMatches] = editable;
  if (!onlyMatch) {
    return { kind: "not_found" };
  }
  return otherMatches.length === 0 &&
    onlyMatch.id === options.openEditorDataPageId
    ? { kind: "editor", dataPageId: onlyMatch.id }
    : { kind: "card", candidates: editable };
}
