#!/usr/bin/env node
/**
 * Read-only verifier for Fly machine status and logs JSON files produced during
 * idle-stop acceptance checks. Validates a single start-to-exit cycle at or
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

function _normalizeSignal({ raw, field }) {
  if (raw === undefined || raw === 0 || raw === -1) {
    return 0;
  }
  if (typeof raw === "number" && Number.isSafeInteger(raw) && raw > 0) {
    return raw;
  }
  throw new Error(`Malformed ${field} in exit_event: ${String(raw)}`);
}

function _normalizeExitCode({ raw, field }) {
  if (raw === undefined) {
    return 0;
  }
  if (typeof raw === "number" && Number.isSafeInteger(raw)) {
    return raw;
  }
  throw new Error(`Malformed ${field} in exit_event: ${String(raw)}`);
}

function _normalizeBool({ raw, field }) {
  if (raw === undefined) {
    return false;
  }
  if (typeof raw === "boolean") {
    return raw;
  }
  throw new Error(`Malformed ${field} in exit_event: ${String(raw)}`);
}

function _normalizeExitEvent(raw) {
  return {
    exit_code: _normalizeExitCode({ raw: raw.exit_code, field: "exit_code" }),
    guest_exit_code: _normalizeExitCode({
      raw: raw.guest_exit_code,
      field: "guest_exit_code",
    }),
    guest_signal: _normalizeSignal({
      raw: raw.guest_signal,
      field: "guest_signal",
    }),
    signal: _normalizeSignal({ raw: raw.signal, field: "signal" }),
    oom_killed: _normalizeBool({ raw: raw.oom_killed, field: "oom_killed" }),
    requested_stop: _normalizeBool({
      raw: raw.requested_stop,
      field: "requested_stop",
    }),
    restarting: _normalizeBool({ raw: raw.restarting, field: "restarting" }),
  };
}

function _isUncleanExit(exitData) {
  return (
    exitData.exit_code !== 0 ||
    exitData.guest_exit_code !== 0 ||
    exitData.guest_signal !== 0 ||
    exitData.signal !== 0 ||
    exitData.oom_killed !== false ||
    exitData.requested_stop !== false ||
    exitData.restarting !== false
  );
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
  const normMonitor =
    monitorExit !== undefined ? _normalizeExitEvent(monitorExit) : undefined;
  const normDirect =
    directExit !== undefined ? _normalizeExitEvent(directExit) : undefined;
  if (normMonitor !== undefined && normDirect !== undefined) {
    const disagrees = EXIT_FIELDS.some((field) => {
      return normMonitor[field] !== normDirect[field];
    });
    if (disagrees) {
      throw new Error(
        "Conflicting MonitorEvent.exit_event and exit_event payloads.",
      );
    }
  }
  const finalExit = normMonitor ?? normDirect;
  if (_isUncleanExit(finalExit)) {
    throw new Error(`Unclean machine exit: ${JSON.stringify(finalExit)}`);
  }
}

function _assertCleanCycleEvents(recentEvents) {
  recentEvents.forEach((ev) => {
    if (ev.type === "restart") {
      throw new Error("Unexpected machine restart event after --since.");
    }
    const rawRestartCount = _asRecord(ev.request)?.restart_count;
    if (
      rawRestartCount !== undefined &&
      (typeof rawRestartCount !== "number" ||
        !Number.isSafeInteger(rawRestartCount) ||
        rawRestartCount !== 0)
    ) {
      throw new Error(`Unexpected restart_count: ${String(rawRestartCount)}`);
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

function _findSinglePostBaselineCycle({ status, sinceMs }) {
  if (status.state !== "stopped") {
    throw new Error(`Expected stopped state, got: ${String(status.state)}`);
  }
  const recent = _parseSortedEvents(status.events).filter((ev) => {
    return ev.timestamp >= sinceMs;
  });
  _assertCleanCycleEvents(recent);
  const starts = recent.filter((ev) => ev.type === "start");
  const exits = recent.filter((ev) => ev.type === "exit");
  if (starts.length !== 1 || exits.length !== 1) {
    throw new Error(
      `Expected 1 start and 1 exit at or after --since, got ${starts.length} start(s) and ${exits.length} exit(s).`,
    );
  }
  const [startEv] = starts;
  const [exitEv] = exits;
  if (startEv.timestamp > exitEv.timestamp) {
    throw new Error("Machine exit occurred before start after --since.");
  }
  _validateExitEvent(exitEv);
  return { cycleStartMs: startEv.timestamp, cycleExitMs: exitEv.timestamp };
}

function _advanceStringChar({ ch, state }) {
  if (state.esc) {
    state.esc = false;
  } else if (ch === "\\") {
    state.esc = true;
  } else if (ch === '"') {
    state.inStr = false;
  }
}

function _parseJsonStream(rawText) {
  const items = [];
  const state = { depth: 0, inStr: false, esc: false, start: -1, offset: 0 };
  Array.from(rawText).forEach((ch) => {
    const idx = state.offset;
    state.offset += ch.length;
    if (state.inStr) {
      _advanceStringChar({ ch, state });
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
      if (state.depth < 0) {
        throw new Error("Unexpected closing brace in fly logs output.");
      }
      if (state.depth === 0 && state.start >= 0) {
        items.push(JSON.parse(rawText.slice(state.start, idx + ch.length)));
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
  const idleWindowStart = Math.max(sinceMs, cycleStartMs - 1000);
  const windowEnd = cycleExitMs + 5000;
  let sawIdleShutdown = false;
  entries.forEach((rawEntry) => {
    const entry = _asRecord(rawEntry);
    if (entry === undefined) {
      return;
    }
    const ts = Date.parse(String(entry.timestamp ?? ""));
    if (!Number.isFinite(ts) || ts < sinceMs || ts > windowEnd) {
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
    if (_inspectAppLogMessage(entry.message) && ts >= idleWindowStart) {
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
  const { cycleStartMs, cycleExitMs } = _findSinglePostBaselineCycle({
    status,
    sinceMs,
  });
  const entries = _parseJsonStream(readFileSync(logsPath, "utf8"));
  _verifyCycleLogs({ entries, sinceMs, cycleStartMs, cycleExitMs });
}

try {
  _main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
