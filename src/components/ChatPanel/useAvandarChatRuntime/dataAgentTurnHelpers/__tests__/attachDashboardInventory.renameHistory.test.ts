import "./attachDashboardInventory.setup";
import {
  makeInventoryTurn as _makeTurn,
  makeInventoryConversation as _makeConversation,
} from "./attachDashboardInventory.fixtures";
import { describe, expect, it } from "vitest";
import { HostedAnswerText } from "$/agent/HostedAnswerText/HostedAnswerText";
import { dashboardEditCopy } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardEditCopy";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs";
import { activateDashboardRenameLocale } from "./dashboardRenameHistory.fixtures";
import { createAgentDashboardRenameReply } from "./dashboardRenameHistory.fixtures";
import { readColdDashboardRenameReply } from "./dashboardRenameHistory.fixtures";

describe("buildAgentTurnInputs per-turn dashboard inventory and hosted privacy", () => {
  it.each([
    {
      locale: "es" as const,
      title: "Cases_Alice",
      outcome: "added_to_editor" as const,
      copyOutcome: "applied" as const,
    },
    {
      locale: "es" as const,
      title: "Cases_Alice",
      outcome: "card_shown" as const,
      copyOutcome: "pending" as const,
    },
    {
      locale: "es" as const,
      title: "Cases_Alice",
      outcome: "unchanged" as const,
      copyOutcome: "unchanged" as const,
    },
    {
      locale: "en" as const,
      title: 'Cases "Alice"',
      outcome: "added_to_editor" as const,
      copyOutcome: "applied" as const,
    },
    {
      locale: "en" as const,
      title: "[dashboard]",
      outcome: "unchanged" as const,
      copyOutcome: "unchanged" as const,
    },
  ])(
    "keeps $locale $outcome rename titles out of stored cold recap payloads",
    async ({ locale, title, outcome, copyOutcome }) => {
      await activateDashboardRenameLocale(locale);
      const { result } = await createAgentDashboardRenameReply({
        title,
        outcome,
      });
      const displayed = dashboardEditCopy({
        kind: "rename",
        title,
        outcome: copyOutcome,
      });
      const safe = dashboardEditCopy({
        kind: "rename",
        title: "[dashboard]",
        outcome: copyOutcome,
      });
      expect(result.content).toEqual([{ type: "text", text: displayed }]);
      expect(displayed).toContain(title);
      if (locale === "es") {
        expect(displayed).toMatch(/panel/);
      }
      expect
        .soft(
          HostedAnswerText.getModelText({
            text: displayed,
            metadata: result.metadata,
          }),
        )
        .toBe(safe);
      expect.soft(result.metadata?.custom?.hostedText).toBe(safe);
      expect(JSON.stringify(result.metadata ?? {})).not.toContain("Alice");
      if (locale === "es") {
        await activateDashboardRenameLocale("en");
      }
      const cold = await readColdDashboardRenameReply(result);
      expect(cold.prompt).toBe(
        `Earlier in this conversation:\nUser: Rename this dashboard\nAssistant: ${safe}\n\nSummarize earlier change`,
      );
      expect(cold.prompt).not.toContain("Alice");
    },
  );

  it.each([
    { locale: "es" as const, title: "Cases_Alice" },
    { locale: "en" as const, title: 'Cases "Alice"' },
  ])(
    "masks display-only $locale rename history from its live copy template",
    async ({ locale, title }) => {
      await activateDashboardRenameLocale(locale);
      const turn = _makeTurn("Summarize earlier change");
      const inputs = buildAgentTurnInputs({
        conversation: _makeConversation(turn),
        turn,
        datasets: [],
        pageContext: undefined,
        privacy: "hosted",
      });
      expect(
        inputs.maskAssistantText(
          dashboardEditCopy({ kind: "rename", title, outcome: "applied" }),
        ),
      ).toBe(
        dashboardEditCopy({
          kind: "rename",
          title: "[dashboard]",
          outcome: "applied",
        }),
      );
    },
  );

  it("bounds legacy cross-locale display-only history to names known on the device", async () => {
    await activateDashboardRenameLocale("es");
    const legacy = dashboardEditCopy({
      kind: "rename",
      title: "Cases_Alice",
      outcome: "applied",
    });
    await activateDashboardRenameLocale("en");
    const turn = _makeTurn("Summarize earlier change");
    const conversation = _makeConversation(turn);
    const unknown = buildAgentTurnInputs({
      conversation,
      turn,
      datasets: [],
      pageContext: undefined,
      privacy: "hosted",
    });
    expect(unknown.maskAssistantText(legacy)).toContain("Cases_Alice");
    const known = buildAgentTurnInputs({
      conversation,
      turn,
      datasets: [],
      privacy: "hosted",
      pageContext: {
        app: "dashboard",
        dashboard: { id: "known-A", name: "Cases_Alice", tiles: [] },
      },
    });
    expect(known.maskAssistantText(legacy)).not.toContain("Alice");
  });
});
