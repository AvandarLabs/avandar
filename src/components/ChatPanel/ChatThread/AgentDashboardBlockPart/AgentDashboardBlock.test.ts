import { describe, expect, it } from "vitest";
import { AgentDashboardBlock } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";

const HEADING = { kind: "HeadingBlock", text: "Deaths" } as const;
const COVID = { id: "d-1", name: "COVID 2022" };

describe("AgentDashboardBlock", () => {
  it("creates a card with a fresh id and reads it back from its data part", () => {
    const card = AgentDashboardBlock.create({
      block: HEADING,
      candidates: [COVID],
    });
    const part = AgentDashboardBlock.toDataPart(card);

    expect(part).toEqual({
      type: "data",
      name: "agent-dashboard-block",
      data: card,
    });
    expect(card.cardId).toMatch(/^[0-9a-f-]{36}$/);
    expect(AgentDashboardBlock.parse(part.data)).toEqual(card);
  });

  it("reads a card stored with no summary, and keeps none it is given", () => {
    const card = AgentDashboardBlock.create({
      block: HEADING,
      candidates: [COVID],
    });

    expect(card).not.toHaveProperty("summary");
    expect(AgentDashboardBlock.parse({ ...card, summary: "old" })).toEqual(
      card,
    );
  });

  it("rejects stored data whose block is invalid or has no candidate", () => {
    const card = AgentDashboardBlock.create({
      block: HEADING,
      candidates: [COVID],
    });

    expect(
      AgentDashboardBlock.parse({ ...card, block: { kind: "HeadingBlock" } }),
    ).toBeUndefined();
    expect(
      AgentDashboardBlock.parse({ ...card, candidates: [] }),
    ).toBeUndefined();
  });

  it("round-trips a v2 rename card through parse", () => {
    const renameCard = AgentDashboardBlock.createEdit({
      proposal: { kind: "rename", title: "Applications" },
      candidates: [COVID],
    });
    expect(AgentDashboardBlock.parse(renameCard)).toEqual(renameCard);
  });

  it("rejects a relative v2 insert card whose anchor dashboard is not among its candidates", () => {
    const badRelative = AgentDashboardBlock.createEdit({
      proposal: {
        kind: "insert",
        block: HEADING,
        placement: { side: "after", anchorId: "puck-1", ordinal: 1 },
        anchorDashboardId: "other-id",
      },
      candidates: [COVID],
    });
    expect(AgentDashboardBlock.parse(badRelative)).toBeUndefined();
  });

  it("round-trips a validated Map card keeping only version 1 and mapId", () => {
    const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const card = AgentDashboardBlock.create({
      block: { kind: "Map", mapId: M1 },
      candidates: [COVID],
    });

    expect(
      AgentDashboardBlock.parse({
        ...card,
        block: { kind: "Map", mapId: M1, name: "Fake" },
      }),
    ).toEqual(card);
    expect(
      AgentDashboardBlock.parse({
        ...card,
        block: { kind: "Map", mapId: "not-a-uuid" },
      }),
    ).toBeUndefined();
  });
});
