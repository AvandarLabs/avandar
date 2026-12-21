import { ZodError } from "zod";
import { VideoThemeError } from "../../videoTheme/VideoThemeError";
import { VIDEO_THEME_MAX_BYTES } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import {
  MAX_ISSUE_MESSAGE_LENGTH,
  MAX_ISSUE_PATH_LENGTH,
  MAX_ISSUES,
} from "./filmThemeMessageSchemas";
import type { VideoThemeIssue } from "../../videoTheme/videoTheme.types";

function _byteLengthOf(value: unknown): number | undefined {
  try {
    return new TextEncoder().encode(JSON.stringify(value) ?? "").byteLength;
  } catch {
    return undefined;
  }
}

function _boundIssues(issues: readonly VideoThemeIssue[]): VideoThemeIssue[] {
  return issues.slice(0, MAX_ISSUES).map((issue) => {
    return {
      path: issue.path.slice(0, MAX_ISSUE_PATH_LENGTH),
      message: issue.message.slice(0, MAX_ISSUE_MESSAGE_LENGTH),
    };
  });
}

/** Converts an unknown validation or resolution error into bounded issues. */
export function getIssuesFromThemeError(
  options: Readonly<{ error: unknown; fallbackCode: string }>,
): VideoThemeIssue[] {
  const { error, fallbackCode } = options;
  if (error instanceof VideoThemeError) {
    return _boundIssues(error.issues);
  }
  if (error instanceof ZodError) {
    return _boundIssues(
      error.issues.map((issue) => {
        return {
          path: issue.path.map(String).join("."),
          message: issue.message,
        };
      }),
    );
  }
  return [{ path: "", message: fallbackCode }];
}

/** Checks serialized payload size before schema parsing across window hops. */
export function getThemePayloadIssue(
  options: Readonly<{
    value: unknown;
    unreadableCode: string;
    tooLargeCode: string;
  }>,
): VideoThemeIssue | undefined {
  const byteLength = _byteLengthOf(options.value);
  if (byteLength === undefined) {
    return { path: "", message: options.unreadableCode };
  }
  return byteLength > VIDEO_THEME_MAX_BYTES
    ? { path: "", message: options.tooLargeCode }
    : undefined;
}
