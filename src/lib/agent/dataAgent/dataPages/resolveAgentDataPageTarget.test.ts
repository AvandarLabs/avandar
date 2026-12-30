import { describe, expect, it, vi } from "vitest";
import { resolveAgentDataPageTarget } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";
import type { ResolveAgentDataPageTargetOptions } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";

const COVID = { id: "d-covid", name: "COVID 2022" };
const MORTALITY = { id: "d-mortality", name: "Mortality" };
const COVID_CASES = { id: "d-covid-cases", name: "COVID", chartCount: 1 };
const COVID_DEATHS = { id: "d-covid-deaths", name: "COVID", chartCount: 2 };

function _options(
  overrides: Partial<ResolveAgentDataPageTargetOptions>,
): ResolveAgentDataPageTargetOptions {
  return {
    requested: "COVID 2022",
    openEditorDataPageId: undefined,
    pageDataPage: undefined,
    contextDataPages: [],
    loadWorkspaceDataPages: vi
      .fn()
      .mockResolvedValue([COVID, MORTALITY, COVID_CASES, COVID_DEATHS]),
    canEdit: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe("resolveAgentDataPageTarget", () => {
  it("sends current to the open editor", async () => {
    await expect(
      resolveAgentDataPageTarget(
        _options({ requested: "current", openEditorDataPageId: COVID.id }),
      ),
    ).resolves.toEqual({ kind: "editor", dataPageId: COVID.id });
  });

  it("sends current to a card for the page's dashboard with no editor open", async () => {
    await expect(
      resolveAgentDataPageTarget(
        _options({ requested: " Current ", pageDataPage: MORTALITY }),
      ),
    ).resolves.toEqual({ kind: "card", candidates: [MORTALITY] });
  });

  it("says no current dashboard on a page without one", async () => {
    await expect(
      resolveAgentDataPageTarget(_options({ requested: "current" })),
    ).resolves.toEqual({ kind: "no_current" });
  });

  it("matches a name ignoring case, spaces, and a trailing word dashboard", async () => {
    await expect(
      resolveAgentDataPageTarget(
        _options({ requested: "  covid   2022 dashboard" }),
      ),
    ).resolves.toEqual({ kind: "card", candidates: [COVID] });
  });

  it("prefers a mention over a workspace dashboard of the same name", async () => {
    const options = _options({
      requested: "COVID",
      contextDataPages: [COVID_DEATHS],
    });

    await expect(resolveAgentDataPageTarget(options)).resolves.toEqual({
      kind: "card",
      candidates: [COVID_DEATHS],
    });
    expect(options.loadWorkspaceDataPages).not.toHaveBeenCalled();
  });

  it("offers a picker when several dashboards share the name", async () => {
    await expect(
      resolveAgentDataPageTarget(_options({ requested: "COVID" })),
    ).resolves.toEqual({
      kind: "card",
      candidates: [COVID_CASES, COVID_DEATHS],
    });
  });

  it("drops matches the user cannot edit", async () => {
    const canEdit = vi.fn(async (dataPageId: string) => {
      return dataPageId !== COVID_CASES.id;
    });

    await expect(
      resolveAgentDataPageTarget(_options({ requested: "COVID", canEdit })),
    ).resolves.toEqual({ kind: "card", candidates: [COVID_DEATHS] });
  });

  it("goes to the editor when the one match is open there", async () => {
    await expect(
      resolveAgentDataPageTarget(
        _options({ openEditorDataPageId: COVID.id }),
      ),
    ).resolves.toEqual({ kind: "editor", dataPageId: COVID.id });
  });

  it("finds nothing for an unknown or uneditable name", async () => {
    await expect(
      resolveAgentDataPageTarget(_options({ requested: "Budget" })),
    ).resolves.toEqual({ kind: "not_found" });
    await expect(
      resolveAgentDataPageTarget(
        _options({ canEdit: vi.fn().mockResolvedValue(false) }),
      ),
    ).resolves.toEqual({ kind: "not_found" });
  });
});
