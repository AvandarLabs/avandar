/**
 * Renders the canonical hook definition (`agent-hooks.json`) into each
 * frontend's own hook config and merges it with entries other tools own, such
 * as the impeccable installer's hooks. Generated commands end with an owner
 * marker comment, so a later sync can find and replace exactly its own
 * handlers. In the named layout (Antigravity) the sync owns one named hook.
 */
import { isDeepStrictEqual } from "node:util";
import type {
  AgentFrontend,
  CanonicalHookCommand,
  CanonicalHooks,
  HookBinding,
  HookGroupName,
} from "./AgentFrontends";

const OWNER_MARKER = "# avandar-agent-hooks:";
const NAMED_HOOK_KEY = "avandar";
const PROJECT_ROOT_TOKEN = "{projectRoot}";
const HOOK_GROUP_NAMES: readonly HookGroupName[] = [
  "sessionStart",
  "afterFileEdits",
];

type JsonObject = Record<string, unknown>;
type CommandHandler = { type: "command"; command: string };

function _isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _isOwnedHandler(handler: unknown): boolean {
  return (
    _isObject(handler) &&
    typeof handler.command === "string" &&
    handler.command.includes(OWNER_MARKER)
  );
}

/** Builds the shell command one frontend runs for one canonical hook. */
function buildCommand(
  frontend: AgentFrontend,
  hook: CanonicalHookCommand,
  binding: HookBinding,
): string {
  const resolved = hook.command
    .split(PROJECT_ROOT_TOKEN)
    .join(frontend.hooks.projectRoot);
  const wrapped = binding.printsEmptyJson
    ? `( ${resolved} ) >&2; hook_status=$?; printf '{}\\n'; exit $hook_status`
    : resolved;
  return `${wrapped} ${OWNER_MARKER}${hook.id}`;
}

function _handlersFor({
  frontend,
  hooks,
  binding,
}: {
  frontend: AgentFrontend;
  hooks: readonly CanonicalHookCommand[];
  binding: HookBinding;
}): CommandHandler[] {
  return hooks.map((hook) => {
    return { type: "command", command: buildCommand(frontend, hook, binding) };
  });
}

function _entryFor({
  frontend,
  hooks,
  binding,
}: {
  frontend: AgentFrontend;
  hooks: readonly CanonicalHookCommand[];
  binding: HookBinding;
}): unknown[] {
  const handlers = _handlersFor({ frontend, hooks, binding });
  const matcher = binding.matcher ? { matcher: binding.matcher } : {};
  if (frontend.hooks.layout === "cursor") {
    return handlers.map((handler) => {
      return { command: handler.command, ...matcher };
    });
  }
  if (frontend.hooks.layout === "named" && !binding.matcher) {
    return handlers;
  }
  return [{ ...matcher, hooks: handlers }];
}

/** The event entries this sync owns for one frontend, keyed by event. */
function renderOwnedEvents(
  frontend: AgentFrontend,
  canonical: CanonicalHooks,
): Record<string, unknown[]> {
  const events: Record<string, unknown[]> = {};
  HOOK_GROUP_NAMES.forEach((groupName) => {
    const hooks = canonical[groupName];
    frontend.hooks.bindings[groupName].forEach((binding) => {
      if (hooks.length === 0) {
        return;
      }
      const entries = _entryFor({ frontend, hooks, binding });
      events[binding.event] = [...(events[binding.event] ?? []), ...entries];
    });
  });
  return events;
}

function _stripOwnedEntry(entry: unknown): unknown {
  if (_isOwnedHandler(entry)) {
    return undefined;
  }
  if (!_isObject(entry) || !Array.isArray(entry.hooks)) {
    return entry;
  }
  const keptHandlers = entry.hooks.filter((handler) => {
    return !_isOwnedHandler(handler);
  });
  const hadOwned = keptHandlers.length !== entry.hooks.length;
  if (hadOwned && keptHandlers.length === 0) {
    return undefined;
  }
  return hadOwned ? { ...entry, hooks: keptHandlers } : entry;
}

function _stripOwnedEvents(events: unknown): Record<string, unknown[]> {
  const kept: Record<string, unknown[]> = {};
  if (!_isObject(events)) {
    return kept;
  }
  Object.entries(events).forEach(([eventName, entries]) => {
    if (!Array.isArray(entries)) {
      kept[eventName] = entries as unknown[];
      return;
    }
    const keptEntries = entries.map(_stripOwnedEntry).filter((entry) => {
      return entry !== undefined;
    });
    if (keptEntries.length > 0 || entries.length === 0) {
      kept[eventName] = keptEntries;
    }
  });
  return kept;
}

function _appendEvents({
  base,
  owned,
}: {
  base: Record<string, unknown[]>;
  owned: Record<string, unknown[]>;
}): Record<string, unknown[]> {
  const merged = { ...base };
  Object.entries(owned).forEach(([eventName, entries]) => {
    merged[eventName] = [...(merged[eventName] ?? []), ...entries];
  });
  return merged;
}

/**
 * Returns the frontend's hook config with this sync's entries replaced by a
 * fresh render of the canonical hooks. Everything else is kept as is.
 */
function mergeHooksConfig(options: {
  existing: unknown;
  frontend: AgentFrontend;
  canonical: CanonicalHooks;
}): JsonObject {
  const existing = _isObject(options.existing) ? options.existing : {};
  const owned = renderOwnedEvents(options.frontend, options.canonical);
  if (options.frontend.hooks.layout === "named") {
    const { [NAMED_HOOK_KEY]: _previous, ...foreign } = existing;
    return { ...foreign, [NAMED_HOOK_KEY]: owned };
  }
  const hooks = _appendEvents({
    base: _stripOwnedEvents(existing.hooks),
    owned,
  });
  if (options.frontend.hooks.layout === "cursor") {
    return { version: existing.version ?? 1, ...existing, hooks };
  }
  return { ...existing, hooks };
}

/** True when the current file text parses to the desired config. */
function isInSync(currentText: string | undefined, desired: unknown): boolean {
  if (currentText === undefined) {
    return false;
  }
  try {
    return isDeepStrictEqual(JSON.parse(currentText), desired);
  } catch {
    return false;
  }
}

/** Serializes a hook config the way the sync writes it to disk. */
function serializeConfig(config: unknown): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}

/** Shared agent hooks sync configuration. */
export const AgentHooksSync = {
  /** Owner marker exposed by `AgentHooksSync`. */
  OWNER_MARKER,
  /** Named hook key exposed by `AgentHooksSync`. */
  NAMED_HOOK_KEY,
  /** Builds command. */
  buildCommand,
  /** Renders owned events. */
  renderOwnedEvents,
  /** Merges hooks config. */
  mergeHooksConfig,
  /** Checks whether in sync applies. */
  isInSync,
  /** Serialize config exposed by `AgentHooksSync`. */
  serializeConfig,
};
