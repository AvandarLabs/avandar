import { assert, describe, expect, it } from "vitest";
import {
  makeCard,
  makeColumns,
  makeConfig,
  makeList,
  makeOldPage,
  makeSection,
  V0_CHART,
  V2_LINE,
  V3_CHART,
} from "../../__tests__/makeAvaPageConfigs";
import { upgradeStoredConfig } from "../upgradeStoredConfig";

function _deepFreeze(value: unknown): void {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(_deepFreeze);
    Object.freeze(value);
  }
}

describe("upgradeStoredConfig", () => {
  it("upgrades a chart inside columns like one outside them", () => {
    const inside = upgradeStoredConfig(
      makeConfig({
        version: 2,
        content: [makeColumns({ id: "cols", col1: [V2_LINE], col2: [] })],
      }),
    );
    const outside = upgradeStoredConfig(
      makeConfig({ version: 2, content: [V2_LINE] }),
    );

    assert(outside.status === "ready");
    assert(inside.status === "ready");
    expect(inside.version).toBe(2);
    expect(inside.page.content[0]?.props).toHaveProperty(
      "col1",
      outside.page.content,
    );
    expect(inside.changes).toEqual([
      {
        blockId: "nested",
        kind: "old_form_in_column",
        detail: expect.any(String),
      },
    ]);
  });

  it("upgrades an unversioned chart three levels deep", () => {
    const config = makeConfig({
      version: undefined,
      content: [
        makeSection({
          id: "s",
          content: [
            makeCard({
              id: "c",
              content: [
                makeColumns({ id: "cols", col1: [V0_CHART], col2: [] }),
              ],
            }),
          ],
        }),
      ],
    });

    const result = upgradeStoredConfig(config);

    assert(result.status === "ready");
    expect(result.page.content).toHaveProperty(
      "0.props.content.0.props.content.0.props.col1.0.props",
      expect.objectContaining({
        id: "nested",
        columnBindingVersion: 0,
        globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
      }),
    );
  });

  it("upgrades a detached chart from the page's original version", () => {
    const config = {
      ...makeConfig({ version: 2, content: [] }),
      zones: { "removed:content": [V2_LINE] },
    };

    const result = upgradeStoredConfig(config);

    assert(result.status === "ready");
    expect(result.page.zones).toMatchObject({
      "removed:content": [
        {
          type: "DataViz",
          props: {
            id: "nested",
            columnBindingVersion: 0,
            vizConfig: { series: [{ key: "cases" }] },
          },
        },
      ],
    });
  });

  it.each([
    null,
    "text",
    { root: {} },
    makeConfig({ version: 99, content: [] }),
  ])("says it cannot read %j", (config) => {
    expect(upgradeStoredConfig(config).status).toBe("unreadable");
  });

  it("reports a newer schema version in the reason", () => {
    const result = upgradeStoredConfig(
      makeConfig({ version: 99, content: [] }),
    );

    expect(result).toMatchObject({
      status: "unreadable",
      detail: expect.stringMatching(/version 99.*newer/i),
    });
  });

  it("uses the title from a legacy root with inline props", () => {
    const result = upgradeStoredConfig({
      root: { title: "Inline title" },
      content: [V0_CHART],
    });

    expect(result).toMatchObject({
      status: "ready",
      page: { root: { props: { schemaVersion: 5, title: "Inline title" } } },
    });
  });

  it("includes the migration error when a saved chart cannot be upgraded", () => {
    const invalid = {
      ...V2_LINE,
      props: { ...V2_LINE.props, vizConfig: { vizType: "unknown" } },
    };

    const result = upgradeStoredConfig(
      makeConfig({ version: 2, content: [invalid] }),
    );

    expect(result).toMatchObject({
      status: "unreadable",
      detail: expect.stringContaining("unknown"),
    });
  });

  it("preserves non-block arrays in block props", () => {
    const list = makeList();
    const config = makeConfig({ version: 2, content: [list] });

    const result = upgradeStoredConfig(config);

    assert(result.status === "ready");
    expect(result.page.content).toEqual([list]);
  });

  it("upgrades a frozen config without changing it", () => {
    const config = structuredClone(
      makeConfig({ version: 3, content: [V3_CHART] }),
    );
    const original = JSON.stringify(config);
    _deepFreeze(config);

    const result = upgradeStoredConfig(config);

    expect(result.status).toBe("ready");
    expect(JSON.stringify(config)).toBe(original);
  });

  it.each([undefined, 1, 2, 3, 4, 5])(
    "only reports nested charts that used the old shape in version %s",
    (version) => {
      const result = upgradeStoredConfig(makeOldPage(version));

      assert(result.status === "ready");
      expect(result.page.root.props?.schemaVersion).toBe(5);
      const changedBlockIds =
        version === undefined || version < 4 ? ["nested"] : [];
      expect(result.changes).toEqual(
        changedBlockIds.map((blockId) => {
          return {
            blockId,
            kind: "old_form_in_column",
            detail: expect.any(String),
          };
        }),
      );
    },
  );
});
