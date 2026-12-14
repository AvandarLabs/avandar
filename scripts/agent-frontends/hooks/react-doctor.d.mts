/** Output shape a frontend expects from the React Doctor hook. */
export type HookOutputFormat =
  | "post-tool-batch"
  | "post-tool-use"
  | "cursor"
  | "antigravity";

/** What the hook does with one payload. */
export type HookDecision =
  | { action: "scan" | "skip"; format: HookOutputFormat; key?: string }
  | {
      action: "mark-pending" | "scan-if-pending";
      format: "antigravity";
      key: string;
    };

/** Decides what to do with one hook payload. */
export declare function decideHookAction(
  input: Record<string, unknown>,
): HookDecision;

/** Builds the hook's stdout text, or null when nothing should be printed. */
export declare function formatHookOutput(
  format: HookOutputFormat,
  message: string | null,
): string | null;
