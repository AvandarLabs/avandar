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
const CLEAN_EXIT = {
  exit_code: 0,
  guest_exit_code: 0,
  guest_signal: 0,
  signal: 0,
  oom_killed: false,
  requested_stop: false,
  restarting: false,
};

function _asRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : undefined;
}

function _parseSinceMs(raw) {
  const trimmed = (raw ?? "").trim();
  if (trimmed.length === 0) {
    throw new Error("--since is required (ISO-8601 UTC or epoch ms).");
  }
  if (/^\d+$/.test(trimmed)) {
    const ms = Number(trimmed);
    if (Number.isFinite(ms) && ms > 0) {
      return ms;
    }
    throw new Error(`Invalid epoch ms for --since: "${trimmed}".`);
  }
  const ms = ISO_WITH_TZ_PATTERN.test(trimmed) ? Date.parse(trimmed) : NaN;
  if (!Number.isFinite(ms)) {
    throw new Error(`Invalid ISO-8601 timestamp for --since: "${trimmed}".`);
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

function _normalizeIntField({ obj, field, signal }) {
  const raw = obj[field];
  if (raw === undefined || (signal && (raw === 0 || raw === -1))) {
    return 0;
  }
  if (
    typeof raw === "number" &&
    Number.isSafeInteger(raw) &&
    (!signal || raw > 0)
  ) {
    return raw;
  }
  throw new Error(`Malformed ${field} in exit_event: ${String(raw)}`);
}

function _normalizeBool({ obj, field }) {
  const raw = obj[field];
  if (raw === undefined) {
    return false;
  }
  if (typeof raw === "boolean") {
    return raw;
  }
  throw new Error(`Malformed ${field} in exit_event: ${String(raw)}`);
}

function _normalizeExitEvent(obj) {
  return {
    exit_code: _normalizeIntField({ obj, field: "exit_code", signal: false }),
    guest_exit_code: _normalizeIntField({
      obj,
      field: "guest_exit_code",
      signal: false,
    }),
    guest_signal: _normalizeIntField({
      obj,
      field: "guest_signal",
      signal: true,
    }),
    signal: _normalizeIntField({ obj, field: "signal", signal: true }),
    oom_killed: _normalizeBool({ obj, field: "oom_killed" }),
    requested_stop: _normalizeBool({ obj, field: "requested_stop" }),
    restarting: _normalizeBool({ obj, field: "restarting" }),
  };
}

function _validateExitEvent(exitEvent) {
  const req = _asRecord(exitEvent.request);
  if (req === undefined) {
    throw new Error("Machine exit event is missing request metadata.");
  }
  const mon = _asRecord(_asRecord(req.MonitorEvent)?.exit_event);
  const dir = _asRecord(req.exit_event);
  if (mon === undefined && dir === undefined) {
    throw new Error("Missing exit_event payload on machine exit event.");
  }
  const normMon = mon !== undefined ? _normalizeExitEvent(mon) : undefined;
  const normDir = dir !== undefined ? _normalizeExitEvent(dir) : undefined;
  if (
    normMon !== undefined &&
    normDir !== undefined &&
    Object.keys(CLEAN_EXIT).some((key) => normMon[key] !== normDir[key])
  ) {
    throw new Error(
      "Conflicting MonitorEvent.exit_event and exit_event payloads.",
    );
  }
  const finalExit = normMon ?? normDir;
  const isUnclean = Object.entries(CLEAN_EXIT).some(
    ([key, cleanValue]) => finalExit[key] !== cleanValue,
  );
  if (isUnclean) {
    throw new Error(`Unclean machine exit: ${JSON.stringify(finalExit)}`);
  }
}

function _assertNoPostBaselineRestarts(recentEvents) {
  recentEvents.forEach((ev) => {
    if (ev.type === "restart") {
      throw new Error("Unexpected machine restart event after --since.");
    }
    const restarts = _asRecord(ev.request)?.restart_count;
    if (restarts !== undefined && restarts !== 0) {
      throw new Error(`Unexpected restart_count: ${String(restarts)}`);
    }
  });
}

function _extractEventId(ev) {
  return typeof ev.id === "string" && ev.id.trim().length > 0
    ? ev.id.trim()
    : undefined;
}

function _eventOrderRank(ev) {
  if (ev.type === "start") {
    if (ev.status === "starting") {
      return 0;
    }
    return ev.status === "started" ? 1 : 2;
  }
  return ev.type === "exit" ? 3 : 4;
}

function _parseSortedEvents(rawEvents) {
  if (!Array.isArray(rawEvents) || rawEvents.length === 0) {
    throw new Error("Machine status contains no lifecycle events.");
  }
  return rawEvents
    .map((ev) => {
      const rec = _asRecord(ev);
      const ts = rec?.timestamp;
      if (typeof ts !== "number" || !Number.isFinite(ts)) {
        throw new Error("Machine event has missing or invalid timestamp.");
      }
      return rec;
    })
    .sort((left, right) => {
      if (left.timestamp !== right.timestamp) {
        return left.timestamp - right.timestamp;
      }
      const rankDiff = _eventOrderRank(left) - _eventOrderRank(right);
      if (rankDiff !== 0) {
        return rankDiff;
      }
      const leftId = _extractEventId(left);
      const rightId = _extractEventId(right);
      return leftId !== undefined && rightId !== undefined
        ? leftId.localeCompare(rightId)
        : 0;
    });
}

function _recordStartEvent({ ev, state }) {
  if (ev.status !== "starting" && ev.status !== "started") {
    throw new Error(`Unexpected start event status: ${String(ev.status)}`);
  }
  const evId = _extractEventId(ev);
  if (ev.status === "starting") {
    if (state.pending !== undefined) {
      throw new Error("Duplicate starting event before started.");
    }
    state.pending = { timestamp: ev.timestamp, id: evId };
    return;
  }
  const startMs =
    state.pending !== undefined ? state.pending.timestamp : ev.timestamp;
  const ids = [state.pending?.id, evId].filter((id) => id !== undefined);
  state.attempts.push({ startMs, startedMs: ev.timestamp, ids });
  state.pending = undefined;
}

function _collectStartAttempts(recentEvents) {
  const state = { pending: undefined, attempts: [] };
  recentEvents.forEach((ev) => {
    if (ev.type === "start") {
      _recordStartEvent({ ev, state });
    } else if (ev.type === "exit" && state.pending !== undefined) {
      throw new Error("Machine exited before start reached started state.");
    }
  });
  if (state.pending !== undefined) {
    throw new Error(
      "Incomplete start progression (starting without started) after --since.",
    );
  }
  return state.attempts;
}

function _findSinglePostBaselineCycle({ status, sinceMs }) {
  if (status.state !== "stopped") {
    throw new Error(`Expected stopped state, got: ${String(status.state)}`);
  }
  const recent = _parseSortedEvents(status.events).filter(
    (ev) => ev.timestamp >= sinceMs,
  );
  _assertNoPostBaselineRestarts(recent);
  const attempts = _collectStartAttempts(recent);
  const exits = recent.filter((ev) => ev.type === "exit");
  if (attempts.length !== 1 || exits.length !== 1) {
    throw new Error(
      `Expected 1 start attempt and 1 exit at or after --since, got ${attempts.length} start attempt(s) and ${exits.length} exit(s).`,
    );
  }
  const [attempt] = attempts;
  const [exitEv] = exits;
  if (attempt.startedMs > exitEv.timestamp) {
    throw new Error(
      "Machine exit occurred before start finished after --since.",
    );
  }
  const exitId = _extractEventId(exitEv);
  if (exitId !== undefined && attempt.ids.includes(exitId)) {
    throw new Error("Machine start and exit events cannot share an event id.");
  }
  _validateExitEvent(exitEv);
  return { cycleStartMs: attempt.startMs, cycleExitMs: exitEv.timestamp };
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
      const msg = String(entry.message ?? "");
      throw new Error(`Error-level Fly app log entry: ${msg}`);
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
  const cycle = _findSinglePostBaselineCycle({ status, sinceMs });
  const entries = _parseJsonStream(readFileSync(logsPath, "utf8"));
  _verifyCycleLogs({ entries, sinceMs, ...cycle });
}

try {
  _main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
