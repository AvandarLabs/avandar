import "./runDataAgentTurn.mentions.setup";
import { makeMap } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { makeAliasHistoryHarness } from "./runDataAgentTurn.aliasHistory.fixtures";
import { DASHBOARD_ID } from "./runDataAgentTurn.fixtures";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader",
  () => {
    return {
      createAgentGadgetContextLoader: () => {
        return {
          load: async (refs: readonly Gadget.Ref[]) => {
            return makeMap(refs, {
              keyFn: ChatMentionToken.buildRefKey,
              valueFn: (ref) => {
                return { kind: "dashboard", ref, name: "Saved", tiles: [] };
              },
            });
          },
        };
      },
    };
  },
);

afterEach(() => {
  vi.clearAllMocks();
});

describe.each(["attached", "mentioned"])(
  "draft title authority through the hosted restoring host, source=%s",
  (source) => {
    it.each(["rename", "heading", "prose"])(
      "expands %s from the live draft when the attached saved name differs",
      async (kind) => {
        const harness = makeAliasHistoryHarness({
          pageName: "Draft",
          earlierAssistant: "Draft versus Saved",
        });
        const ref = {
          gadgetType: "dashboard" as const,
          gadgetId: DASHBOARD_ID,
          subId: null,
        };
        harness.setModelScript(async (host) => {
          if (kind === "rename") {
            await host.renameDashboard?.({
              dashboard: "[dashboard 1]",
              title: "[dashboard 1] plus notes",
            });
          } else if (kind === "heading") {
            await host.addDashboardBlock?.({
              dashboard: "[dashboard 1]",
              block: { kind: "HeadingBlock", text: "[dashboard 1] notes" },
            });
          }
          return {
            text: kind === "prose" ? "I am using [dashboard 1]." : "Done.",
          };
        });
        const question =
          source === "mentioned"
            ? `Apply this request to ${ChatMentionToken.buildToken(ref)}`
            : "Apply this dashboard request";
        const result = await harness.run(question, {
          gadgetContext: {
            attachedRefs: source === "attached" ? [ref] : [],
            contexts: new Map([
              [
                ChatMentionToken.buildRefKey(ref),
                { kind: "dashboard", ref, name: "Saved", tiles: [] },
              ],
            ]),
          },
        });
        expect(harness.prompts[0]).toContain('Dashboard: "[dashboard 1]"');
        expect(harness.prompts[0]).toContain('Dashboard "[dashboard 1]"');
        if (source === "mentioned") {
          expect(harness.prompts[0]).toContain(
            'Apply this request to @"[dashboard 1]"',
          );
        }
        expect(harness.prompts[0]).not.toContain("Draft");
        expect(harness.prompts[0]).not.toContain("Saved");
        if (kind === "rename") {
          expect(harness.read()?.root.props?.title).toBe("Draft plus notes");
        }
        if (kind === "heading") {
          expect(harness.read()?.content[0]?.props).toMatchObject({
            text: "Draft notes",
          });
        }
        if (kind === "prose") {
          expect(result.content).toEqual([
            { type: "text", text: "I am using Draft." },
          ]);
        }
      },
    );
  },
);
