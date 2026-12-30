import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";

type LogLevel = "error" | "info" | "warn";

type LogEntry = {
  level: LogLevel;
  details: Readonly<Record<string, unknown>>;
  message: string;
};

/** A logger that keeps every entry, for tests. */
export type RecordingLogger = JobServerLogger & { entries: LogEntry[] };

/** Creates a logger whose entries a test can read back. */
export function createRecordingLogger(): RecordingLogger {
  const entries: LogEntry[] = [];
  const recordAt = (level: LogLevel): JobServerLogger[LogLevel] => {
    return (details, message) => {
      entries.push({ level, details, message });
    };
  };
  return {
    entries,
    info: recordAt("info"),
    warn: recordAt("warn"),
    error: recordAt("error"),
  };
}
