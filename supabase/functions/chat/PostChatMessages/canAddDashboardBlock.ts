import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";

/**
 * Checks whether a chat turn may add a dashboard block: when no app is given,
 * in the Data Explorer, or in Dashboards with a dashboard open.
 * `makeChatToolConfigFromOptions` uses it to offer the tool and
 * `parseOpenRouterResponse` uses it to accept the model's call.
 */
export function canAddDashboardBlock(
  options: Readonly<{ app?: ChatPageContext.ChatApp; dashboardId?: string }>,
): boolean {
  return (
    options.app === undefined ||
    options.app === "data-explorer" ||
    (options.app === "dashboards" && Boolean(options.dashboardId))
  );
}
