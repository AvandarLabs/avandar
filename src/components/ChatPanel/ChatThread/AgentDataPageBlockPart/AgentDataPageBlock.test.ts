import { describe, expect, it } from "vitest";
import { AgentDataPageBlock } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";

const HEADING = { kind: "HeadingBlock", text: "Deaths" } as const;
const COVID = { id: "d-1", name: "COVID 2022" };

describe("AgentDataPageBlock", () => {
  it("creates a card with a fresh id and reads it back from its data part", () => {
    const card = AgentDataPageBlock.create({
      block: HEADING,
      candidates: [COVID],
    });
    const part = AgentDataPageBlock.toDataPart(card);

    expect(part).toEqual({
      type: "data",
      name: "agent-data-page-block",
      data: card,
    });
    expect(card.cardId).toMatch(/^[0-9a-f-]{36}$/);
    expect(AgentDataPageBlock.parse(part.data)).toEqual(card);
  });

  it("reads a card stored with no summary, and keeps none it is given", () => {
    const card = AgentDataPageBlock.create({
      block: HEADING,
      candidates: [COVID],
    });

    expect(card).not.toHaveProperty("summary");
    expect(AgentDataPageBlock.parse({ ...card, summary: "old" })).toEqual(
      card,
    );
  });

  it("rejects stored data whose block is invalid or has no candidate", () => {
    const card = AgentDataPageBlock.create({
      block: HEADING,
      candidates: [COVID],
    });

    expect(
      AgentDataPageBlock.parse({ ...card, block: { kind: "HeadingBlock" } }),
    ).toBeUndefined();
    expect(
      AgentDataPageBlock.parse({ ...card, candidates: [] }),
    ).toBeUndefined();
  });

  it("round-trips a validated Map card keeping only version 1 and mapId", () => {
    const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const card = AgentDataPageBlock.create({
      block: { kind: "Map", mapId: M1 },
      candidates: [COVID],
    });

    expect(
      AgentDataPageBlock.parse({
        ...card,
        block: { kind: "Map", mapId: M1, name: "Fake" },
      }),
    ).toEqual(card);
    expect(
      AgentDataPageBlock.parse({
        ...card,
        block: { kind: "Map", mapId: "not-a-uuid" },
      }),
    ).toBeUndefined();
  });
});
