#!/usr/bin/env node
/**
 * Read-only verifier for Fly machine status and logs JSON files produced during
 * idle-stop acceptance checks. Validates the latest start-to-exit cycle at or
 * after `--since`, enforcing clean exit metadata and app idle shutdown logs.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const ISO_WITH_TZ_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const EXIT_FIELDS = [
  "exit_code",
  "guest_exit_code",
  "guest_signal",
  "signal",
  "oom_killed",
  "requested_stop",
  "restarting",
];

function _asRecord(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  return value;
}

function _parseSinceMs(raw) {
  const trimmed = (raw ?? "").trim();
  if (trimmed.length === 0) {
    throw new Error("--since is required (ISO-8601 UTC or epoch ms).");
  }
  if (/^\d+$/.test(trimmed)) {
    const ms = Number(trimmed);
    if (!Number.isFinite(ms) || ms <= 0) {
      throw new Error(`Invalid epoch ms for --since: "${trimmed}".`);
    }
    return ms;
  }
  if (!ISO_WITH_TZ_PATTERN.test(trimmed)) {
    throw new Error(`Invalid ISO-8601 timestamp for --since: "${trimmed}".`);
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    throw new Error(`Unparseable timestamp for --since: "${trimmed}".`);
  }
  return ms;
}

function _parseCliArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      status: { type: "string" },
      logs: { type: "string" },
      since: { type: "string" },
    },
  });
  const statusPath = (values.status ?? "").trim();
  const logsPath = (values.logs ?? "").trim();
  if (statusPath.length === 0 || logsPath.length === 0) {
    throw new Error("--status and --logs paths are required.");
  }
  return { statusPath, logsPath, sinceMs: _parseSinceMs(values.since) };
}

function _normalizeExitEvent(raw) {
  return {
    exit_code: raw.exit_code ?? 0,
    guest_exit_code: raw.guest_exit_code ?? 0,
    guest_signal: raw.guest_signal ?? 0,
    signal: raw.signal ?? 0,
    oom_killed: raw.oom_killed ?? false,
    requested_stop: raw.requested_stop ?? false,
    restarting: raw.restarting ?? false,
  };
}

function _validateExitEvent(exitEvent) {
  const req = _asRecord(exitEvent.request);
  if (req === undefined) {
    throw new Error("Machine exit event is missing request metadata.");
  }
  const monitorExit = _asRecord(_asRecord(req.MonitorEvent)?.exit_event);
  const directExit = _asRecord(req.exit_event);
  if (monitorExit === undefined && directExit === undefined) {
    throw new Error("Missing exit_event payload on machine exit event.");
  }
  if (monitorExit !== undefined && directExit !== undefined) {
    const normMonitor = _normalizeExitEvent(monitorExit);
    const normDirect = _normalizeExitEvent(directExit);
    const disagrees = EXIT_FIELDS.some((field) => {
      return normMonitor[field] !== normDirect[field];
    });
    if (disagrees) {
      throw new Error(
        "Conflicting MonitorEvent.exit_event and exit_event payloads.",
      );
    }
  }
  const resolved = _normalizeExitEvent(monitorExit ?? directExit);
  const unclean =
    resolved.exit_code !== 0 ||
    resolved.guest_exit_code !== 0 ||
    resolved.guest_signal !== 0 ||
    resolved.signal !== 0 ||
    resolved.oom_killed !== false ||
    resolved.requested_stop !== false ||
    resolved.restarting !== false;
  if (unclean) {
    throw new Error(`Unclean machine exit: ${JSON.stringify(resolved)}`);
  }
}

function _assertCleanCycleEvents(cycleEvents) {
  cycleEvents.forEach((ev) => {
    if (ev.type === "restart") {
      throw new Error("Unexpected machine restart event in latest cycle.");
    }
    const restartCount = _asRecord(ev.request)?.restart_count ?? 0;
    if (
      typeof restartCount !== "number" ||
      !Number.isFinite(restartCount) ||
      restartCount > 0
    ) {
      throw new Error(`Unexpected restart_count: ${String(restartCount)}`);
    }
  });
}

function _parseSortedEvents(rawEvents) {
  if (!Array.isArray(rawEvents) || rawEvents.length === 0) {
    throw new Error("Machine status contains no lifecycle events.");
  }
  return rawEvents
    .map((ev) => {
      const rec = _asRecord(ev);
      if (
        rec === undefined ||
        typeof rec.timestamp !== "number" ||
        !Number.isFinite(rec.timestamp)
      ) {
        throw new Error("Machine event has missing or invalid timestamp.");
      }
      return rec;
    })
    .sort((left, right) => {
      return left.timestamp - right.timestamp;
    });
}

function _findLatestCycle({ status, sinceMs }) {
  if (status.state !== "stopped") {
    throw new Error(`Expected stopped state, got: ${String(status.state)}`);
  }
  const recent = _parseSortedEvents(status.events).filter((ev) => {
    return ev.timestamp >= sinceMs;
  });
  const lastStartIdx = recent.findLastIndex((ev) => ev.type === "start");
  const lastExitIdx = recent.findLastIndex((ev) => ev.type === "exit");
  if (lastStartIdx < 0 || lastExitIdx < 0 || lastStartIdx > lastExitIdx) {
    throw new Error(
      "Missing completed start-to-exit cycle at or after --since.",
    );
  }
  const cycleEvents = recent.slice(lastStartIdx, lastExitIdx + 1);
  _assertCleanCycleEvents(cycleEvents);
  const startEv = cycleEvents[0];
  const exitEv = cycleEvents.at(-1);
  _validateExitEvent(exitEv);
  return { cycleStartMs: startEv.timestamp, cycleExitMs: exitEv.timestamp };
}

function _parseJsonStream(rawText) {
  const items = [];
  const state = { depth: 0, inStr: false, esc: false, start: -1 };
  Array.from(rawText).forEach((ch, idx) => {
    if (state.inStr) {
      if (state.esc) {
        state.esc = false;
      } else if (ch === "\\") {
        state.esc = true;
      } else if (ch === '"') {
        state.inStr = false;
      }
      return;
    }
    if (ch === '"') {
      state.inStr = true;
      return;
    }
    if (ch === "{") {
      if (state.depth === 0) {
        state.start = idx;
      }
      state.depth += 1;
    } else if (ch === "}") {
      state.depth -= 1;
      if (state.depth === 0 && state.start >= 0) {
        items.push(JSON.parse(rawText.slice(state.start, idx + 1)));
        state.start = -1;
      }
    }
  });
  if (state.depth !== 0 || state.inStr) {
    throw new Error("Incomplete JSON object in fly logs output.");
  }
  return items;
}

function _inspectAppLogMessage(message) {
  if (typeof message !== "string" || !message.trim().startsWith("{")) {
    return false;
  }
  let parsed;
  try {
    parsed = JSON.parse(message);
  } catch {
    return false;
  }
  const appLog = _asRecord(parsed);
  if (appLog === undefined) {
    return false;
  }
  if (typeof appLog.level === "number" && appLog.level >= 50) {
    throw new Error(`Runtime error log: ${String(appLog.msg ?? "")}`);
  }
  const isNormalInfo = typeof appLog.level === "number" && appLog.level <= 30;
  if (typeof appLog.errorName === "string" && !isNormalInfo) {
    throw new Error(`Startup error log: ${appLog.errorName}`);
  }
  return appLog.msg === "Shutting down." && appLog.reason === "idle";
}

function _getLogProvider(entry) {
  const meta = _asRecord(entry.meta);
  const eventUpper = _asRecord(meta?.Event);
  const eventLower = _asRecord(meta?.event);
  const raw = eventUpper?.Provider ?? eventLower?.provider ?? "";
  return typeof raw === "string" ? raw.toLowerCase() : "";
}

function _verifyCycleLogs({ entries, sinceMs, cycleStartMs, cycleExitMs }) {
  const windowStart = Math.max(sinceMs, cycleStartMs - 1000);
  const windowEnd = cycleExitMs + 5000;
  let sawIdleShutdown = false;
  entries.forEach((rawEntry) => {
    const entry = _asRecord(rawEntry);
    if (entry === undefined) {
      return;
    }
    const ts = Date.parse(String(entry.timestamp ?? ""));
    if (!Number.isFinite(ts) || ts < windowStart || ts > windowEnd) {
      return;
    }
    const provider = _getLogProvider(entry);
    if (provider === "proxy" || provider === "runner") {
      return;
    }
    if (entry.level === "error" || entry.level === "fatal") {
      throw new Error(
        `Error-level Fly app log entry: ${String(entry.message ?? "")}`,
      );
    }
    if (_inspectAppLogMessage(entry.message)) {
      sawIdleShutdown = true;
    }
  });
  if (!sawIdleShutdown) {
    throw new Error("Missing idle shutdown log entry for latest cycle.");
  }
}

function _main() {
  const { statusPath, logsPath, sinceMs } = _parseCliArgs(
    process.argv.slice(2),
  );
  const status = _asRecord(JSON.parse(readFileSync(statusPath, "utf8")));
  if (status === undefined) {
    throw new Error("Machine status JSON must be an object.");
  }
  const { cycleStartMs, cycleExitMs } = _findLatestCycle({ status, sinceMs });
  const entries = _parseJsonStream(readFileSync(logsPath, "utf8"));
  _verifyCycleLogs({ entries, sinceMs, cycleStartMs, cycleExitMs });
}

try {
  _main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
