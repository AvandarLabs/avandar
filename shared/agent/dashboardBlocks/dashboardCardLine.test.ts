import { describe, expect, it } from "vitest";
import { formatDashboardCardLine } from "$/agent/dashboardBlocks/dashboardCardLine.ts";

const identity = (text: string): string => {
  return text;
};

describe("formatDashboardCardLine", () => {
  it.each([false, true])(
    "keeps an opaque reference in a confirmed rename, unsaved=%s",
    (isUnsaved) => {
      const line = formatDashboardCardLine(
        {
          kind: "confirmed",
          operation: "rename",
          dashboardName: "Private title",
          dashboardRef: "[dashboard 1]",
          isUnsaved,
        },
        identity,
      );
      expect(line).toContain("Confirmed: renamed [dashboard 1]");
      expect(line).not.toContain("Private title");
      expect(line.includes("not saved yet")).toBe(isUnsaved);
    },
  );

  it.each([false, true])(
    "retains identity and accurate no-op copy for an unchanged rename, dirty=%s",
    (isUnsaved) => {
      const line = formatDashboardCardLine(
        {
          kind: "confirmed",
          operation: "rename",
          dashboardName: "Private title",
          dashboardRef: "[dashboard 1]",
          isUnsaved,
          unchanged: true,
        },
        identity,
      );
      expect(line).toContain("[dashboard 1]");
      expect(line).not.toContain("Private title");
      expect(line).not.toContain("Confirmed: renamed");
      expect(line).toContain(
        isUnsaved
          ? "title matched the open editor draft while the editor had unsaved changes at confirmation time"
          : "already had that title",
      );
    },
  );

  it("says a confirmed block was added, masking the name", () => {
    expect(
      formatDashboardCardLine(
        { kind: "confirmed", dashboardName: "Kings deaths", isUnsaved: false },
        (text) => {
          return text.replace("Kings", "<value 1>");
        },
      ),
    ).toBe(
      '<dashboard_card>Confirmed: added to "<value 1> deaths".</dashboard_card>',
    );
  });

  it("says when the block went into the open editor unsaved", () => {
    expect(
      formatDashboardCardLine(
        { kind: "confirmed", dashboardName: "COVID 2022", isUnsaved: true },
        identity,
      ),
    ).toBe(
      '<dashboard_card>Confirmed: added to "COVID 2022" in the open editor, not saved yet.</dashboard_card>',
    );
  });

  it("says a cancelled card added nothing", () => {
    expect(formatDashboardCardLine({ kind: "cancelled" }, identity)).toBe(
      "<dashboard_card>Cancelled: nothing was added.</dashboard_card>",
    );
  });

  it("distinguishes unchanged dirty draft from persisted no-op", () => {
    expect(
      formatDashboardCardLine(
        {
          kind: "confirmed",
          dashboardName: "COVID 2022",
          isUnsaved: true,
          operation: "rename",
          unchanged: true,
        },
        identity,
      ),
    ).toBe(
      "<dashboard_card>Confirmed: title matched the open editor draft while the editor had unsaved changes at confirmation time.</dashboard_card>",
    );
    expect(
      formatDashboardCardLine(
        {
          kind: "confirmed",
          dashboardName: "COVID 2022",
          isUnsaved: false,
          operation: "rename",
          unchanged: true,
        },
        identity,
      ),
    ).toBe(
      "<dashboard_card>Confirmed: dashboard already had that title.</dashboard_card>",
    );
  });
});
