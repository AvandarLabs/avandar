import { describe, expect, it } from "vitest";
import {
  DashboardInventorySchema,
  isDashboardInventoryValidForQuestion,
} from "$/agent/dashboardBlocks/DashboardInventory";
import {
  createDashboardTokenAllocator,
  getPlacementFromPosition,
  makeDashboardSnapshot,
} from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/dashboardSnapshot/dashboardSnapshot";
import { CURRENT_SCHEMA_VERSION } from "@/views/DashboardApp/AvaPage/migrations/config";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

type ContentItem = AvaPageData["content"][number];

function _makePage(content: ContentItem[]): AvaPageData {
  return {
    root: {
      props: {
        title: "SECRET_ROOT_TITLE",
        subtitle: "SECRET_SUBTITLE",
        author: "SECRET_AUTHOR",
        publishedAt: "",
        horizontalPadding: "md",
        verticalPadding: "md",
        containerMaxWidth: { unit: "%", value: 100 },
        theme: "default",
        typography: "system",
        isAuthorHidden: true,
        isPublishedAtHidden: true,
        isSubtitleHidden: true,
        isTitleHidden: false,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    },
    content,
  };
}

function _makeHeading(options: { id: string; text: string }): ContentItem {
  return {
    type: "HeadingBlock",
    props: { id: options.id, text: options.text, level: 2, align: "left" },
  };
}

function _makeTableBlock(options: { id: string; data: string }): ContentItem {
  return {
    type: "TableBlock",
    props: {
      id: options.id,
      data: options.data,
      delimiter: "comma",
      hasHeader: true,
    },
  };
}

function _makeDataViz(options: {
  id: string;
  prompt: string;
  vizType: "table" | "bar" | "line" | "area" | "scatter" | "pie";
  rawSql?: string;
}): ContentItem {
  return {
    type: "DataViz",
    props: {
      id: options.id,
      columnBindingVersion: 1,
      columnBindings: {
        version: 1,
        scopeKey: options.id,
        sqlKey: "",
        columns: [],
      },
      globalFilterTargets: {},
      nlQuery: {
        prompt: options.prompt,
        rawSql: options.rawSql ?? "SELECT SECRET_COL FROM secret_table",
        generations: [],
      },
      vizType: options.vizType,
      vizConfig: {} as never,
      globalFilterSubscription: { mode: "all" } as never,
      localFilters: [],
    },
  };
}

describe("makeDashboardSnapshot", () => {
  it("retains a late exact match in page order and counts omitted content", () => {
    const content = Array.from({ length: 30 }, (_, index) => {
      const ordinal = index + 1;
      if (ordinal === 27) {
        return _makeHeading({ id: "puck-id-27", text: "Gastos fijos" });
      }
      return _makeHeading({
        id: `puck-id-${ordinal}`,
        text: `Block ${ordinal}`,
      });
    });

    const snapshot = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: _makePage(content),
      question: "Agrega una nota tras Gastos fijos",
    });

    const ordinals = snapshot.inventory.items.map((item) => {
      return item.ordinal;
    });
    expect(ordinals).toEqual([
      ...Array.from({ length: 23 }, (_, index) => {
        return index + 1;
      }),
      27,
    ]);
    expect(snapshot.inventory.omitted).toBe(6);
    expect(snapshot.anchors.size).toBe(24);
    const lateItem = snapshot.inventory.items.find((item) => {
      return item.ordinal === 27;
    });
    expect(lateItem?.match).toBeDefined();
    expect(snapshot.anchors.get(lateItem?.id ?? "")).toEqual({
      anchorId: "puck-id-27",
      ordinal: 27,
    });
  });

  it("indexes the exact original UTF-16 span across emoji, decomposed accents, and whitespace", () => {
    const question = "📊 tras GASTO\u0301S   FIJOS";
    const snapshot = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: _makePage([
        _makeHeading({ id: "puck-id-1", text: "Gastos fijos" }),
      ]),
      question,
    });

    const match = snapshot.inventory.items[0]?.match;
    expect(match).toBeDefined();
    expect(question.slice(match?.start, match?.end)).toBe(
      "GASTO\u0301S   FIJOS",
    );
    expect(
      isDashboardInventoryValidForQuestion({
        inventory: snapshot.inventory,
        question,
      }),
    ).toBe(true);
  });

  it("marks both items when two blocks share the matched name", () => {
    const snapshot = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: _makePage([
        _makeHeading({ id: "p1", text: "Overview" }),
        _makeHeading({ id: "p2", text: "Expenses" }),
        _makeHeading({ id: "p3", text: "Notes" }),
        _makeHeading({ id: "p4", text: "Summary" }),
        _makeHeading({ id: "p5", text: "Expenses" }),
      ]),
      question: "Add a callout after Expenses",
    });

    const matchedOrdinals = snapshot.inventory.items
      .filter((item) => {
        return item.match !== undefined;
      })
      .map((item) => {
        return item.ordinal;
      });
    expect(matchedOrdinals).toEqual([2, 5]);
  });

  it("prefers the longest bounded phrase over an overlapping substring", () => {
    const snapshot = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: _makePage([
        _makeHeading({ id: "p1", text: "Sales" }),
        _makeHeading({ id: "p2", text: "Sales by Region" }),
      ]),
      question: "Add a note after Sales by Region",
    });

    expect(snapshot.inventory.items[0]?.match).toBeUndefined();
    expect(snapshot.inventory.items[1]?.match).toBeDefined();
  });

  it("reveals structure only and excludes saved text, URLs, SQL, cells, and stable IDs", () => {
    const snapshot = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: _makePage([
        {
          type: "ParagraphBlock",
          props: { id: "puck-id-para", text: "SECRET_BODY", align: "left" },
        },
        _makeTableBlock({ id: "puck-id-tbl", data: "a,b\nSECRET_CELL,1" }),
        {
          type: "EmbedBlock",
          props: {
            id: "puck-id-emb",
            title: "SECRET_EMBED",
            url: "https://secret.example.com",
            height: 300,
          },
        },
        _makeDataViz({
          id: "puck-id-viz",
          prompt: "SECRET_PROMPT",
          vizType: "bar",
          rawSql: "SELECT SECRET_SQL FROM private_data",
        }),
        {
          type: "Section",
          props: {
            id: "puck-id-sec",
            background: "subtle",
            maxWidth: "normal",
            padding: "md",
            content: [
              _makeHeading({ id: "puck-id-nested", text: "SECRET_NESTED" }),
            ],
          },
        },
      ]),
      question: "Add a divider",
    });

    const serialized = JSON.stringify(snapshot.inventory);
    expect(serialized).not.toMatch(/SECRET|https:|SELECT|puck-id/);
    expect(DashboardInventorySchema.safeParse(snapshot.inventory).success).toBe(
      true,
    );
    expect(snapshot.inventory.items).toHaveLength(5);
    expect(snapshot.inventory.items[4]).toMatchObject({
      kind: "layout",
      label: "section",
    });
  });

  it("treats TableBlock and table DataViz alike as tables", () => {
    const snapshot = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: _makePage([
        _makeTableBlock({ id: "t1", data: "a,b\n1,2" }),
        _makeDataViz({ id: "t2", prompt: "Orders", vizType: "table" }),
      ]),
      question: "Add a note above the table",
    });

    const tableLabels = snapshot.inventory.items.map((item) => {
      return item.label;
    });
    expect(tableLabels).toEqual(["table", "table"]);
    expect(
      snapshot.inventory.items.every((item) => {
        return item.kind === "table";
      }),
    ).toBe(true);
  });

  it("excludes duplicate or empty top-level IDs and counts them as omitted", () => {
    const snapshot = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: _makePage([
        _makeHeading({ id: "dup", text: "One" }),
        _makeHeading({ id: "unique", text: "Two" }),
        _makeHeading({ id: "dup", text: "Three" }),
        _makeHeading({ id: "  ", text: "Blank" }),
      ]),
      question: "Add a divider",
    });

    expect(snapshot.inventory.items).toHaveLength(1);
    expect(snapshot.inventory.items[0]?.ordinal).toBe(2);
    expect(snapshot.inventory.omitted).toBe(3);
  });

  it("allocates non-recycled tokens across turns using a conversation allocator", () => {
    const allocateToken = createDashboardTokenAllocator();
    const page = _makePage([
      _makeHeading({ id: "h1", text: "First" }),
      _makeHeading({ id: "h2", text: "Second" }),
    ]);

    const turn1 = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: page,
      question: "Add a divider",
      allocateToken,
    });
    const turn2 = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-2",
      data: page,
      question: "Add a divider",
      allocateToken,
    });

    expect(
      turn1.inventory.items.map((item) => {
        return item.id;
      }),
    ).toEqual(["b1", "b2"]);
    expect(
      turn2.inventory.items.map((item) => {
        return item.id;
      }),
    ).toEqual(["b3", "b4"]);
    expect(
      turn2.inventory.items.map((item) => {
        return item.ordinal;
      }),
    ).toEqual([1, 2]);
  });

  it("marks kept tied items ambiguous when truncation hides another matching item", () => {
    const content = Array.from({ length: 26 }, (_, index) => {
      return _makeHeading({ id: `h-${index + 1}`, text: "Expenses" });
    });

    const snapshot = makeDashboardSnapshot({
      dashboardId: "dash-1",
      turnId: "turn-1",
      data: _makePage(content),
      question: "Add a note after Expenses",
    });

    expect(snapshot.inventory.items).toHaveLength(24);
    expect(snapshot.inventory.omitted).toBe(2);
    expect(snapshot.inventory.items[0]?.ambiguous).toBe(true);
  });
});

describe("getPlacementFromPosition", () => {
  const snapshot = makeDashboardSnapshot({
    dashboardId: "dash-1",
    turnId: "turn-1",
    data: _makePage([_makeHeading({ id: "puck-1", text: "Overview" })]),
    question: "Add a note after Overview",
  });

  it("rejects relative placement for another dashboard", () => {
    const otherDashboard = getPlacementFromPosition({
      dashboardId: "dash-2",
      turnId: "turn-1",
      snapshot,
      position: { after: "b1" },
    });
    expect(otherDashboard).toBe("open_dashboard");
  });

  it("rejects relative placement from a stale turn", () => {
    const previousTurn = getPlacementFromPosition({
      dashboardId: "dash-1",
      turnId: "turn-2",
      snapshot,
      position: { after: "b1" },
    });
    expect(previousTurn).toBe("stale");
  });

  it("appends with fallback for an unknown token on the matching dashboard and turn", () => {
    const unmapped = getPlacementFromPosition({
      dashboardId: "dash-1",
      turnId: "turn-1",
      snapshot,
      position: { before: "b99" },
    });
    expect(unmapped).toEqual({ edge: "bottom", fallback: true });
  });

  it("resolves absolute edges and omission without a snapshot", () => {
    expect(
      getPlacementFromPosition({
        dashboardId: "dash-2",
        turnId: "turn-1",
        position: "top",
      }),
    ).toEqual({ edge: "top", fallback: false });
    expect(
      getPlacementFromPosition({
        dashboardId: "dash-2",
        turnId: "turn-1",
      }),
    ).toEqual({ edge: "bottom", fallback: false });
  });
});
