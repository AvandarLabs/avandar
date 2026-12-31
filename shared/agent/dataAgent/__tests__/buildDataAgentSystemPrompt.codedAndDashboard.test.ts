import { describe, expect, it } from "vitest";
import {
  CODED_DATASETS,
  DATASETS,
} from "$/agent/dataAgent/__tests__/buildDataAgentSystemPrompt.fixtures.ts";
import { buildDataAgentSystemPrompt } from "$/agent/dataAgent/buildDataAgentSystemPrompt.ts";
import { DATA_AGENT_PROMPT_ID } from "$/agent/dataAgent/dataAgentTools.ts";
import { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes.ts";

describe("buildDataAgentSystemPrompt coded columns and dashboard rules", () => {
  it("lists a decoded column as the labels it now holds, in v5's own form", () => {
    const codes = ColumnCodes.fromRows({
      bindings: [
        {
          id: "binding-gender",
          datasetColumnId: "col-gender",
          dictionaryId: "dict-1",
          entryId: "entry-sex",
          codeListId: "list-sex",
          mode: "convert",
          direction: "decode",
          keepsOriginal: false,
          pinnedPairs: undefined,
          pinnedIsOrdered: undefined,
          appliedDictionaryVersion: 1,
        },
      ],
      dictionaries: [{ id: "dict-1", name: "NYS codes", version: 1 }],
      entries: [
        {
          id: "entry-sex",
          name: "sex",
          description: "Sex recorded on the case report.",
        },
      ],
      codeLists: [
        {
          id: "list-sex",
          name: "Sex (1/2/9)",
          isOrdered: false,
          pairs: CODED_DATASETS[0]!.columns[1]!.codes!.pairs,
        },
      ],
    }).get("col-gender")!;

    const prompt = buildDataAgentSystemPrompt({
      datasets: [
        {
          ...CODED_DATASETS[0]!,
          columns: [
            {
              name: "GENDER",
              dataType: "varchar",
              codes: ColumnCodes.toContext(codes),
            },
          ],
        },
      ],
      today: "2026-11-13",
      promptId: "data-agent-v5",
    });

    // The unlabeled 9 is not a value a decoded column can hold as a label,
    // so it is left out, as for any column of labels.
    expect(prompt).toContain(
      't0 = "Bronx line list": GENDER text\n  - GENDER: values Male, Female. Sex recorded on the case report.',
    );
  });

  it("lists a coded column's codes and description under its dataset in v5", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: CODED_DATASETS,
      today: "2026-11-12",
      promptId: "data-agent-v5",
    });

    expect(prompt).toContain(
      't0 = "Bronx line list": CaseNo text, GENDER int, onset_dt date\n  - CaseNo: Case number from the county.\n  - GENDER: codes 1=Male, 2=Female, 9=(no label) (missing). Sex recorded on the case report.',
    );
  });

  it.each(["data-agent-v3", "data-agent-v4"] as const)(
    "leaves code lists out of %s's datasets",
    (promptId) => {
      const prompt = buildDataAgentSystemPrompt({
        datasets: CODED_DATASETS,
        today: "2026-11-12",
        promptId,
      });

      expect(prompt).not.toContain("1=Male");
      expect(prompt).toContain(
        't0 = "Bronx line list": CaseNo text, GENDER int, onset_dt date\n\nToday',
      );
    },
  );

  it("names columns past v5's code-list budget instead of listing them", () => {
    const pairs = Array.from({ length: 30 }, (_, index) => {
      return {
        code: String(index),
        label: `Label number ${index}`,
        acceptedSpellings: [],
        isMissing: false,
      };
    });
    const columns = Array.from({ length: 20 }, (_, index) => {
      return {
        name: `coded_${index}`,
        dataType: "bigint",
        codes: { direction: "decode" as const, pairs },
      };
    });

    const prompt = buildDataAgentSystemPrompt({
      datasets: [{ ...CODED_DATASETS[0]!, columns }],
      today: "2026-11-12",
      promptId: "data-agent-v5",
    });
    const datasetsBlock = prompt.slice(prompt.indexOf("\n\nDATASETS\n"));

    expect(datasetsBlock).toContain("  - coded_0: codes 0=Label number 0");
    expect(datasetsBlock).not.toContain("  - coded_19:");
    expect(datasetsBlock).toMatch(
      /\n\(and \d+ more columns with code lists\)\n\nToday/,
    );
    expect(datasetsBlock.length).toBeLessThan(5000);
  });

  it("tells v5 to filter on the code and never guess a missing label", () => {
    const v5 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-12",
      promptId: "data-agent-v5",
    });

    expect(v5).toContain("CODED COLUMNS");
    expect(v5).toContain('Filter and group on the code ("GENDER" = 2');
    expect(v5).toContain("Never guess it.");
  });

  it("builds v5 from all of v4, then the coded-column rules", () => {
    const v4 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-12",
      promptId: "data-agent-v4",
    });
    const v5 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-12",
      promptId: "data-agent-v5",
    });
    const v4Instructions = v4.slice(0, v4.indexOf("\n\nDATASETS\n"));
    const v5Instructions = v5.slice(0, v5.indexOf("\n\nDATASETS\n"));

    expect(v4Instructions).not.toContain("CODED COLUMNS");
    expect(
      v5Instructions.startsWith(`${v4Instructions}\n\nCODED COLUMNS\n`),
    ).toBe(true);
  });

  it("builds v6 as v5 plus the dashboard rules", () => {
    const instructionsOf = (promptId: "data-agent-v5" | "data-agent-v6") => {
      const prompt = buildDataAgentSystemPrompt({
        datasets: DATASETS,
        today: "2026-11-18",
        promptId,
      });
      return prompt.slice(0, prompt.indexOf("\n\nDATASETS\n"));
    };
    const v5 = instructionsOf("data-agent-v5");
    const v6 = instructionsOf("data-agent-v6");

    expect(v6.startsWith(`${v5}\n\nDASHBOARD BLOCKS\n`)).toBe(true);
    expect(v6).toContain("add_dashboard_block");
    expect(v6).toContain("<dashboard_card>");
    expect(DATA_AGENT_PROMPT_ID).toBe("data-agent-v9");
  });

  it("builds v8 as v5 plus the revised dashboard rename and placement rules", () => {
    const v5 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-18",
      promptId: "data-agent-v5",
    });
    const v8 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-18",
      promptId: "data-agent-v8",
    });

    expect(
      v8.startsWith(
        `${v5.slice(0, v5.indexOf("\n\nDATASETS\n"))}\n\nDASHBOARD EDITS\n`,
      ),
    ).toBe(true);
    expect(v8).toContain("rename_dashboard");
    expect(v8).toContain("block.position");
    expect(v8).toContain("add_dashboard_block");
    expect(v8).not.toContain("<dashboard_maps>");
  });

  it("tells v6 to ask which chart before changing how one is shown, right after the run_query sentence", () => {
    const v5 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-18",
      promptId: "data-agent-v5",
    });
    const v6 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-18",
      promptId: "data-agent-v6",
    });
    const dashboardRules = v6.slice(v6.indexOf("DASHBOARD BLOCKS"));
    const bullets = dashboardRules.split("\n- ");
    const addBullet = bullets[1]!;
    const changeBullet = bullets[2]!;

    expect(v5).not.toContain("how a chart on the page is shown");
    expect(
      addBullet.endsWith("a question about the data, uses run_query."),
    ).toBe(true);
    expect(changeBullet).toContain("Changing how a chart on the page is shown");
    expect(changeBullet).toContain(
      "When the page lists more than one chart and the user names none, call ask_user with their titles as options, and run no query until they answer.",
    );
    expect(changeBullet).toContain(
      "A request to add, put, or pin something on a dashboard is not covered by this rule",
    );
    expect(bullets[3]).toMatch(/^dashboard: "current"/);
  });

  it("tells v6 not to copy a dashboard's year into a chart or drop rows from a ranking, right after the DataViz bullet", () => {
    const v5 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-18",
      promptId: "data-agent-v5",
    });
    const v6 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-18",
      promptId: "data-agent-v6",
    });
    const bullets = v6.slice(v6.indexOf("DASHBOARD BLOCKS")).split("\n- ");
    const dataVizIndex = bullets.findIndex((bullet) => {
      return bullet.startsWith("DataViz is a chart or table from SQL");
    });
    const filterBullet = bullets[dataVizIndex + 1]!;

    expect(v5).not.toContain("are labels, not filters");
    expect(dataVizIndex).toBeGreaterThan(0);
    expect(
      filterBullet.startsWith(
        "A dashboard's name, title, and charts are labels, not filters.",
      ),
    ).toBe(true);
    expect(filterBullet).toContain(
      "Never copy their year or place into a chart or table you build from the user's words",
    );
    expect(filterBullet).toContain(
      "use only the filters and period the user asked for, and all dates when they named no period",
    );
    expect(filterBullet).toContain("only when the user refers to that period");
    expect(filterBullet).toContain(
      "A chart copied from the page keeps its own filters.",
    );
    expect(filterBullet).toContain(
      'A ranking or top-N is still a total, so each total keeps the "Unassigned" and "Out of <state>" rows, as the SQL rules say.',
    );
    expect(filterBullet).not.toMatch(/covid|2022/i);
  });

  it.each([
    "data-agent-v1",
    "data-agent-v2",
    "data-agent-v3",
    "data-agent-v4",
    "data-agent-v5",
  ] as const)("leaves the dashboard rules out of %s", (promptId) => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-18",
      promptId,
    });

    expect(prompt).not.toContain("DASHBOARD BLOCKS");
    expect(prompt).not.toContain("add_dashboard_block");
  });

  it("lists v6's datasets and code lists exactly as v5 does", () => {
    const datasetsOf = (promptId: "data-agent-v5" | "data-agent-v6") => {
      const prompt = buildDataAgentSystemPrompt({
        datasets: CODED_DATASETS,
        today: "2026-11-18",
        promptId,
      });
      return prompt.slice(prompt.indexOf("\n\nDATASETS\n"));
    };

    expect(datasetsOf("data-agent-v6")).toContain("GENDER: codes 1=Male");
    expect(datasetsOf("data-agent-v6")).toBe(datasetsOf("data-agent-v5"));
  });

  it("builds v7 with map-aware dashboard rules and places saved maps between DATASETS and Today", () => {
    const mapId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const href = `/acme/map?datasetId=${DATASETS[0]!.id}`;
    const v7 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-12-21",
      promptId: "data-agent-v7",
      dashboardMaps: {
        status: "available",
        maps: [{ id: mapId, name: "Origins", datasetIds: [DATASETS[0]!.id] }],
        links: [{ datasetId: DATASETS[0]!.id, href }],
      },
    });
    const v7MissingContext = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-12-21",
      promptId: "data-agent-v7",
    });
    const v6WithMaps = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-12-21",
      promptId: "data-agent-v6",
      dashboardMaps: {
        status: "available",
        maps: [{ id: mapId, name: "Origins", datasetIds: [DATASETS[0]!.id] }],
        links: [{ datasetId: DATASETS[0]!.id, href }],
      },
    });

    expect(v7).not.toContain("Every other kind holds text you write");
    expect(v7).toContain("SAVED MAPS IN DASHBOARDS");
    expect(v7).toContain('block: { kind: "Map"');
    expect(v7).toContain("Origins");
    expect(v7).toContain(href);
    expect(v7.indexOf("DATASETS")).toBeLessThan(v7.indexOf("<dashboard_maps>"));
    expect(v7.indexOf("<dashboard_maps>")).toBeLessThan(
      v7.indexOf("Today is 2026-12-21."),
    );
    expect(v7MissingContext).toContain('"status":"unavailable"');
    expect(v6WithMaps).not.toContain("<dashboard_maps>");
    expect(v6WithMaps).not.toContain("Origins");
  });

  it("gives v9 both the rename and placement rules and the saved maps", () => {
    const mapId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const v9 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-12-21",
      promptId: "data-agent-v9",
      dashboardMaps: {
        status: "available",
        maps: [{ id: mapId, name: "Origins", datasetIds: [DATASETS[0]!.id] }],
        links: [],
      },
    });

    expect(v9).toContain("call rename_dashboard");
    expect(v9).toContain("block.position");
    expect(v9).toContain('block: { kind: "Map"');
    expect(v9).toContain("SAVED MAPS IN DASHBOARDS");
    expect(v9).toContain(mapId);
    expect(v9).not.toContain("Every other kind holds text you write");
  });

  it("keeps v7 free of the rename and placement rules its tabs cannot run", () => {
    const v7 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-12-21",
      promptId: "data-agent-v7",
    });

    expect(v7).not.toContain("rename_dashboard");
    expect(v7).not.toContain("block.position");
  });
});
