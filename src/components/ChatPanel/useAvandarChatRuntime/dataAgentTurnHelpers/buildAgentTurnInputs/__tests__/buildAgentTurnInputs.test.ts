// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { buildAgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";
import {
  IDENTITY,
  DATASETS,
  PAGE,
  makeTurnInputConversation as _conversation,
  makeTurnInputTurn as _turn,
} from "./buildAgentTurnInputs.fixtures";
import type {
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";

afterEach(() => {
  window.localStorage.clear();
});

describe("buildAgentTurnInputs", () => {
  it("redacts and masks on a hosted turn", () => {
    const turn = _turn();
    const inputs = buildAgentTurnInputs({
      conversation: _conversation(turn),
      datasets: DATASETS,
      pageContext: PAGE,
      turn,
      privacy: "hosted",
    });
    expect(inputs.blocks.pageBlock).toContain("'<value 1>'");
    expect(inputs.blocks.pageBlock).not.toContain("Jane Doe");
  });

  it("keeps real values and three charts of SQL on a device turn", () => {
    const turn = _turn();
    const inputs = buildAgentTurnInputs({
      conversation: _conversation(turn),
      datasets: DATASETS,
      pageContext: PAGE,
      turn,
      privacy: "device",
    });
    const sqlCount = inputs.blocks.pageBlock?.split("WHERE").length ?? 0;

    expect(inputs.blocks.pageBlock).toContain("'Jane Doe'");
    expect(sqlCount - 1).toBe(3);
  });

  describe("a Data Explorer page that shows nothing", () => {
    const EMPTY_EXPLORER_PAGE = {
      app: "data-explorer" as const,
      explorer: { resultColumns: [] },
    };
    const QUERY_PAGE = {
      app: "data-explorer" as const,
      explorer: {
        sql: 'SELECT SUM("deaths") FROM "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa"',
        resultColumns: [{ name: "sum", dataType: "bigint" }],
      },
    };

    function _pageBlock({
      privacy,
      pageContext,
      lastPageBlock,
    }: {
      privacy: "hosted" | "device";
      pageContext: typeof EMPTY_EXPLORER_PAGE | typeof QUERY_PAGE;
      lastPageBlock?: string;
    }): string | undefined {
      const turn = _turn();
      return buildAgentTurnInputs({
        conversation: { ..._conversation(turn), lastPageBlock },
        datasets: DATASETS,
        pageContext,
        turn,
        privacy,
      }).blocks.pageBlock;
    }

    it("sends a device turn no page block", () => {
      expect(
        _pageBlock({ privacy: "device", pageContext: EMPTY_EXPLORER_PAGE }),
      ).toBeUndefined();
    });

    it("sends a hosted turn its page block", () => {
      expect(
        _pageBlock({ privacy: "hosted", pageContext: EMPTY_EXPLORER_PAGE }),
      ).toBe("<current_page>\nPage: Data Explorer\n</current_page>");
    });

    it("sends a device turn the block of a Data Explorer that shows a query", () => {
      expect(
        _pageBlock({ privacy: "device", pageContext: QUERY_PAGE }),
      ).toContain("Query on screen:");
    });

    it("sends a device turn the empty block once the model last heard of a query on screen", () => {
      const block = _pageBlock({ privacy: "device", pageContext: QUERY_PAGE });
      expect(
        _pageBlock({
          privacy: "device",
          pageContext: EMPTY_EXPLORER_PAGE,
          lastPageBlock: block,
        }),
      ).toBe("<current_page>\nPage: Data Explorer\n</current_page>");
    });
  });

  it("sends each resolved card once, after the reply", () => {
    AgentDashboardCardStore.setStatus(IDENTITY, "card-1", {
      status: "confirmed",
      dashboardId: "d-1",
      dashboardName: "COVID 2022",
      isUnsaved: false,
      isReported: false,
    });
    const turn = _turn();
    const options = {
      conversation: _conversation(turn),
      datasets: DATASETS,
      pageContext: undefined,
      turn,
      privacy: "hosted" as const,
    };

    const first = buildAgentTurnInputs(options);
    expect(first.dashboardCardLines).toEqual([
      '<dashboard_card>Confirmed: added to "[dashboard 1]".</dashboard_card>',
    ]);
    expect(buildAgentTurnInputs(options).dashboardCardLines).toHaveLength(1);

    first.onReplied?.();

    expect(buildAgentTurnInputs(options).dashboardCardLines).toEqual([]);
  });

  it("writes nothing and notifies no card after a reply with no card to report", () => {
    const onWrite = vi.fn();
    const unsubscribe = AgentDashboardCardStore.subscribe(onWrite);
    const turn = _turn();
    const inputs = buildAgentTurnInputs({
      conversation: _conversation(turn),
      datasets: DATASETS,
      pageContext: undefined,
      turn,
      privacy: "hosted",
    });

    inputs.onReplied?.();
    unsubscribe();

    expect(inputs.dashboardCardLines).toEqual([]);
    expect(onWrite).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
  });

  describe("names that hold a personal value", () => {
    const JANE_CARD = {
      status: "confirmed",
      dashboardId: "d-1",
      dashboardName: "Jane Doe visits",
      isUnsaved: false,
      isReported: false,
    } as const;
    const JANE_REF = {
      gadgetType: "dataset",
      gadgetId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      subId: null,
    } as const;

    function _janeTurn(): DataAgentTurnOptions {
      return {
        ..._turn(),
        titleMaskRef: { current: undefined },
        gadgetContext: {
          attachedRefs: [],
          contexts: new Map([
            [
              ChatMentionToken.buildRefKey(JANE_REF),
              { kind: "dataset", ref: JANE_REF, name: "Jane Doe visits" },
            ],
          ]),
        },
      } as DataAgentTurnOptions;
    }

    function _build({
      privacy,
      conversation,
    }: {
      privacy: "hosted" | "device";
      conversation?: DataAgentConversation;
    }) {
      AgentDashboardCardStore.setStatus(IDENTITY, "card-1", JANE_CARD);
      const turn = _janeTurn();
      const currentConversation = conversation ?? _conversation(turn);
      currentConversation.turnRef.current = turn;
      return {
        turn,
        inputs: buildAgentTurnInputs({
          conversation: currentConversation,
          datasets: DATASETS,
          pageContext: PAGE,
          turn,
          privacy,
        }),
      };
    }

    it("masks the dashboard name in a hosted card line", () => {
      const { inputs } = _build({ privacy: "hosted" });

      expect(inputs.dashboardCardLines).toEqual([
        '<dashboard_card>Confirmed: added to "[dashboard 1]".</dashboard_card>',
      ]);
    });

    it("keeps the dashboard name in a device card line", () => {
      const { inputs } = _build({ privacy: "device" });

      expect(inputs.dashboardCardLines).toEqual([
        '<dashboard_card>Confirmed: added to "Jane Doe visits".</dashboard_card>',
      ]);
    });

    describe("a dashboard name that looks personal on its own", () => {
      const EMAIL_NAME = "jane.doe@example.com";

      function _cardLines(privacy: "hosted" | "device") {
        AgentDashboardCardStore.setStatus(IDENTITY, "card-1", {
          ...JANE_CARD,
          dashboardName: EMAIL_NAME,
        });
        const turn = _turn();
        return buildAgentTurnInputs({
          conversation: _conversation(turn),
          datasets: DATASETS,
          pageContext: undefined,
          turn,
          privacy,
        }).dashboardCardLines;
      }

      it("is hidden in a hosted card line", () => {
        expect(_cardLines("hosted")).toEqual([
          '<dashboard_card>Confirmed: added to "[dashboard 1]".</dashboard_card>',
        ]);
      });

      it("is kept in a device card line", () => {
        expect(_cardLines("device")).toEqual([
          `<dashboard_card>Confirmed: added to "${EMAIL_NAME}".</dashboard_card>`,
        ]);
      });
    });

    it("keeps real names even when the vault holds the value", () => {
      const turn = _turn();
      const conversation = _conversation(turn);
      buildAgentTurnInputs({
        conversation,
        datasets: DATASETS,
        pageContext: PAGE,
        turn,
        privacy: "hosted",
      });

      const { inputs } = _build({ privacy: "device", conversation });

      expect(inputs.dashboardCardLines?.[0]).toContain("Jane Doe visits");
      expect(inputs.maskAssistantText("Jane Doe had 2")).toBe("Jane Doe had 2");
    });

    it("names a personal-looking chart title only on a device turn", () => {
      const tileRef = {
        ...JANE_REF,
        gadgetType: "dashboard_tile",
        subId: "t1",
      } as const;
      const email = "jane.doe@example.com";
      const turn = {
        ..._turn(),
        gadgetContext: {
          attachedRefs: [],
          contexts: new Map([
            [
              ChatMentionToken.buildRefKey(tileRef),
              {
                kind: "dashboard_tile",
                ref: tileRef,
                dashboardName: "Visits",
                tile: { title: email, chartType: "bar", sql: "" },
              },
            ],
          ]),
        },
      } as DataAgentTurnOptions;
      const options = {
        conversation: _conversation(turn),
        datasets: DATASETS,
        pageContext: undefined,
        turn,
      };

      const hosted = buildAgentTurnInputs({ ...options, privacy: "hosted" });
      const device = buildAgentTurnInputs({ ...options, privacy: "device" });

      expect(hosted.nameOf(tileRef)).not.toContain(email);
      expect(device.nameOf(tileRef)).toContain(email);
    });

    it("gives a hosted turn's title the vault's mask", () => {
      const { turn } = _build({ privacy: "hosted" });
      expect(turn.titleMaskRef?.current?.("Jane Doe summary")).toBe(
        "<value 1> summary",
      );
    });

    it("leaves a device turn's title mask unset", () => {
      const { turn } = _build({ privacy: "device" });

      expect(turn.titleMaskRef?.current).toBeUndefined();
    });

    it("masks a mention's name and an earlier reply on a hosted turn", () => {
      const { inputs } = _build({ privacy: "hosted" });

      expect(inputs.nameOf(JANE_REF)).toBe("<value 1> visits");
      expect(inputs.maskAssistantText("Jane Doe had 2")).toBe(
        "<value 1> had 2",
      );
    });

    it("shows a hosted turn's reply with the vault's value in place of its placeholder", () => {
      const { inputs } = _build({ privacy: "hosted" });

      expect(inputs.unmaskReplyText?.("<value 1> had 2 visits.")).toBe(
        "Jane Doe had 2 visits.",
      );
    });

    it("leaves a placeholder the vault does not hold as written in a hosted reply", () => {
      const { inputs } = _build({ privacy: "hosted" });

      expect(inputs.unmaskReplyText?.("<value 7> had 2 visits.")).toBe(
        "<value 7> had 2 visits.",
      );
    });

    it("gives a device turn no way to unmask its reply", () => {
      const { inputs } = _build({ privacy: "device" });

      expect(inputs.unmaskReplyText).toBeUndefined();
    });

    it("keeps a mention's name and an earlier reply real on a device turn", () => {
      const { inputs } = _build({ privacy: "device" });

      expect(inputs.nameOf(JANE_REF)).toBe("Jane Doe visits");
      expect(inputs.maskAssistantText("Jane Doe had 2")).toBe("Jane Doe had 2");
    });
  });
});
