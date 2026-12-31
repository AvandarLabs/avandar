import { describe, expect, it } from "vitest";
import { getAgentDashboardTargetFromOptions } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { AgentDashboardTarget } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";

const ALPHA = { id: "alias-A", name: "Alpha" };
const LITERAL = { id: "literal-B", name: "[dashboard 1]" };
const SUFFIXED = { id: "literal-C", name: "[dashboard 1] dashboard" };

/** Requests an alias of `ALPHA` with `open` in the editor. */
function _requestAlias(options: {
  requested: string;
  open?: typeof ALPHA;
  isShadowed?: boolean;
  /** `device` has no aliases, and `inactive` knows none by this number. */
  alias?: "active" | "inactive" | "device";
}): Promise<AgentDashboardTarget> {
  const { requested, open, isShadowed, alias = "active" } = options;
  return getAgentDashboardTargetFromOptions({
    requested,
    openEditorDashboardId: open?.id,
    pageDashboard: open,
    contextDashboards: [],
    loadWorkspaceDashboards: async () => {
      return open ? [ALPHA, open] : [ALPHA];
    },
    canEdit: async () => {
      return true;
    },
    shadowedAliases: new Set(isShadowed ? ["[dashboard 1]"] : []),
    getDashboardIdFromAlias:
      alias === "device"
        ? undefined
        : (normalizedAlias) => {
            return alias === "active" && normalizedAlias === "[dashboard 1]"
              ? ALPHA.id
              : undefined;
          },
  });
}

describe.each([
  "[dashboard 1]",
  "[dashboard 1] dashboard",
  '"[DASHBOARD 1]  Dashboard"',
])("alias requested as %s", (requested) => {
  it("offers its target, then the open dashboard literally named like it", async () => {
    expect(await _requestAlias({ requested, open: LITERAL })).toEqual({
      kind: "card",
      candidates: [ALPHA, LITERAL],
    });
  });

  it("asks before using an alias an earlier chat also showed", async () => {
    expect(
      await _requestAlias({ requested, open: ALPHA, isShadowed: true }),
    ).toEqual({ kind: "card", candidates: [ALPHA] });
  });

  it("goes to the editor when its target is open there", async () => {
    expect(await _requestAlias({ requested, open: ALPHA })).toEqual({
      kind: "editor",
      dashboardId: ALPHA.id,
    });
  });

  it("goes to a card when its target is not open", async () => {
    expect(await _requestAlias({ requested })).toEqual({
      kind: "card",
      candidates: [ALPHA],
    });
  });

  it("finds nothing when inactive, even with a literal match open", async () => {
    expect(
      await _requestAlias({ requested, open: LITERAL, alias: "inactive" }),
    ).toEqual({ kind: "not_found" });
  });

  it("goes to the open literal match on a device turn", async () => {
    expect(
      await _requestAlias({ requested, open: LITERAL, alias: "device" }),
    ).toEqual({ kind: "editor", dashboardId: LITERAL.id });
  });
});

describe("a dashboard literally named with an alias and the word dashboard", () => {
  const requested = SUFFIXED.name;

  it("is a picker candidate beside the alias target", async () => {
    expect(await _requestAlias({ requested, open: SUFFIXED })).toEqual({
      kind: "card",
      candidates: [ALPHA, SUFFIXED],
    });
  });

  it("goes to the editor by name on a device turn", async () => {
    expect(
      await _requestAlias({ requested, open: SUFFIXED, alias: "device" }),
    ).toEqual({ kind: "editor", dashboardId: SUFFIXED.id });
  });
});
