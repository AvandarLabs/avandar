import { afterEach, describe, expect, it } from "vitest";
import { buildChatSessionTitleExcerpt } from "$/agent/chatTitle/buildChatSessionTitleExcerpt.ts";
import { dashboardEditCopy } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditCopy";
import {
  activateDashboardRenameLocale,
  createAgentDashboardRenameReply,
  reloadDashboardRenameThread,
} from "./dashboardRenameHistory.fixtures";

const OFFLINE_ANSWER = "[An answer from the offline model, not shown]";

afterEach(async () => {
  return activateDashboardRenameLocale("en");
});

describe("dashboard rename title excerpts from actual producer metadata", () => {
  it.each([
    { locale: "es" as const, title: "Cases_Alice" },
    { locale: "en" as const, title: 'Cases "Alice"' },
  ])(
    "uses the actual $locale rename producer metadata in the first-turn title excerpt",
    async ({ locale, title }) => {
      await activateDashboardRenameLocale(locale);
      const produced = await createAgentDashboardRenameReply({
        title,
        outcome: "added_to_editor",
      });
      const excerpt = buildChatSessionTitleExcerpt({
        messages: reloadDashboardRenameThread(produced.result),
        mask: produced.mask,
        offlineAnswerText: OFFLINE_ANSWER,
      });
      const safe = dashboardEditCopy({
        kind: "rename",
        title: "[dashboard]",
        outcome: "applied",
      });
      expect(excerpt).toBe(`user: Rename this dashboard\nassistant: ${safe}`);
      expect(excerpt).not.toContain("Alice");
    },
  );
});
