import type { ILogger } from "@logger/Logger.types.ts";

const LOG_HEADER_FONT_SIZE = "11px";
const LOG_BODY_FONT_SIZE = "13px";

const LOG_HEADER_STYLES = `color: #102a43; font-weight: bold; font-size: ${LOG_HEADER_FONT_SIZE};`;
const LOG_BODY_STYLES = `background: #168d36; color: #ffffff; font-size: ${LOG_BODY_FONT_SIZE};`;

type LogCaller = {
  fnName: string;
  location?: string;
};

/**
 * Extracts the function and location from a stack trace.
 * NOTE: this function is tightly coupled to our Logger. It assumes the stack
 * was retrieved at the start of a `Logger` function with no further
 * indirection.
 *
 * @param callStack - The stack trace to extract from.
 * @returns An array of objects containing the function name and location.
 */
function _getFunctionsFromLoggerStack(callStackString: string): LogCaller[] {
  // Get the stack trace, skip the first few to skip the layers of indirection
  // within the Logger itself that led to this function call.
  const stack = callStackString
    .split("\n")
    .slice(3)
    .map((line) => {
      // Extract just the function/file name from the stack
      const callerString = line.trim().split("at ")[1] ?? "";
      const callerParts = callerString.split(" ");

      if (callerParts.length === 1 && callerParts[0] === "") {
        return {
          fnName: "Unknown caller",
          location: "Unknown location",
        };
      }

      const callerFnName =
        callerParts.length === 1 ? "anonymous" : callerParts[0]!;
      const callerLocation =
        callerParts.length === 1 ? callerParts[0]! : callerParts[1]!;

      const callerLocationParts =
        callerLocation.split("?")[0]?.split("/") ?? [];

      const callerFilename = callerLocationParts
        .slice(callerLocationParts.length < 3 ? 0 : 3)
        .join("/")
        .replace("(", "")
        .replace(")", "");

      return {
        fnName: callerFnName,
        location: callerFilename,
      };
    });
  return stack;
}

function _makeLogHeading(logType: "WARN" | "LOG", caller: LogCaller): string {
  const baseHeading = `%c [${logType}] ${caller.fnName}`;
  return caller.location ? `${baseHeading} [${caller.location}]` : baseHeading;
}

function _getCallerFromConfig(callerName: string | undefined): LogCaller {
  if (callerName) {
    return { fnName: callerName, location: "" };
  }
  const stack = _getFunctionsFromLoggerStack(new Error().stack ?? "");
  return stack[0]!;
}

type EmitStyledConsoleMessageOptions = {
  method: "warn" | "log";
  logType: "WARN" | "LOG";
  headerBg: string;
  caller: LogCaller;
  styledMsgTemplate: string;
  trailingSpace: string;
  args: readonly unknown[];
};

function _emitStyledConsoleMessage({
  method,
  logType,
  headerBg,
  caller,
  styledMsgTemplate,
  trailingSpace,
  args,
}: Readonly<EmitStyledConsoleMessageOptions>): void {
  const styles = [
    `background: ${headerBg}; ${LOG_HEADER_STYLES}`,
    args.length > 1 ? LOG_BODY_STYLES : `font-size: ${LOG_BODY_FONT_SIZE};`,
  ];
  const logHeading = _makeLogHeading(logType, caller);
  console[method](
    `${logHeading}\n${styledMsgTemplate}${trailingSpace}`,
    ...styles,
    ...args,
  );
}

type BuildLoggerOutputMethodsOptions = {
  state: { enabled: boolean };
  suppressConsoleLog: boolean;
  callerName: string | undefined;
  styledMsgTemplate: string;
};

function _buildLoggerOutputMethods(
  opts: Readonly<BuildLoggerOutputMethodsOptions>,
): Pick<ILogger, "error" | "warn" | "log"> {
  const { state, suppressConsoleLog, callerName, styledMsgTemplate } = opts;
  return {
    error: (error: unknown, extraData?: unknown): void => {
      if (state.enabled) {
        console.error(error, extraData);
      }
    },
    warn: (...args: unknown[]): void => {
      if (state.enabled) {
        const caller = _getCallerFromConfig(callerName);
        _emitStyledConsoleMessage({
          method: "warn",
          logType: "WARN",
          headerBg: "#f6db6d",
          caller,
          styledMsgTemplate,
          trailingSpace: "",
          args,
        });
      }
    },
    log: (...args: unknown[]): void => {
      if (state.enabled && !suppressConsoleLog) {
        const caller = _getCallerFromConfig(callerName);
        _emitStyledConsoleMessage({
          method: "log",
          logType: "LOG",
          headerBg: "#d5f5fa",
          caller,
          styledMsgTemplate,
          trailingSpace: " ",
          args,
        });
      }
    },
  };
}

type CreateWebLoggerConfig = {
  loggerName?: string;
  callerName?: string;
  enabled?: boolean;
  suppressConsoleLog?: boolean;
};

/**
 * Creates a new logger instance.
 *
 * @param config - Configuration options for the logger.
 * @param config.loggerName - The name of the logger.
 * @param config.enabled - Whether to enable the logger. Defaults to true.
 * @param config.suppressConsoleLog - Avoid printing to console for `log` calls.
 * @returns A new logger instance.
 */
export function createWebLogger(config?: CreateWebLoggerConfig): ILogger {
  const {
    loggerName,
    callerName,
    enabled = true,
    suppressConsoleLog = false,
  } = config ?? {};
  const styledMsgTemplate = loggerName ? `%c [${loggerName}] %s` : "%c %s";
  const state = { enabled };

  return {
    isEnabled: (): boolean => {
      return state.enabled;
    },
    setEnabled: (newEnabledState: boolean): ILogger => {
      return createWebLogger({ ...config, enabled: newEnabledState });
    },
    setCallerName: (newCallerName: string): ILogger => {
      return createWebLogger({ ...config, callerName: newCallerName });
    },
    appendName: (name: string): ILogger => {
      const newLoggerName = loggerName ? `${loggerName}:${name}` : name;
      return createWebLogger({ ...config, loggerName: newLoggerName });
    },
    ..._buildLoggerOutputMethods({
      state,
      suppressConsoleLog,
      callerName,
      styledMsgTemplate,
    }),
  };
}

/** The base logger, with no name */
export const Logger: ILogger = createWebLogger();
