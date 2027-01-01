/** Settings-only blocks keep their content and explain skipped filters. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { render, screen } from "@/test-utils";
import { makeStubDataSource } from "../../data/makeStubDataSource.testUtils";
import { GadgetFrame } from "../GadgetFrame";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: { id: "actor" } };
        },
      };
    },
  };
});
const filters: DataPageDocument.Filter[] = ["County", "Year"].map((label) => {
  return {
    id: label,
    label,
    targets: [{ datasetId: "a", columnName: label }],
    mode: "select_multi",
    options: [],
    defaults: [],
  };
});
const blocks: DataPageDocument.GadgetBlock[] = [
  {
    id: "e",
    type: "gadget",
    kind: "embed",
    name: "Embed",
    settings: { url: "https://example.org" },
  },
  {
    id: "t",
    type: "gadget",
    kind: "static_table",
    name: "Table",
    settings: { rows: [["Kern"]], hasHeaderRow: false },
  },
];
const data = makeStubDataSource({ load: vi.fn() });
function draw({
  block,
  mode,
  choices,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  mode: "edit" | "read";
  choices: Record<string, { in: string[] }>;
}>) {
  const scope = BlockFilterScope.get({
    block,
    filters,
    choices,
    fields: { datasets: {}, caseTypes: {} },
  });
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <GadgetFrame
        block={block}
        mode={mode}
        data={data}
        scope={scope}
        onChange={mode === "edit" ? vi.fn() : undefined}
      />
    </QueryClientProvider>,
  );
}
it.each(
  blocks.flatMap((block) => {
    return (["edit", "read"] as const).map((mode) => {
      return { block, mode };
    });
  }),
)("shows skipped filters alongside $block.kind in $mode", ({ block, mode }) => {
  draw({
    block,
    mode,
    choices: { County: { in: ["Kern"] }, Year: { in: ["2020"] } },
  });
  expect(screen.getByText(/Not filtered by County.*Year/)).toBeVisible();
  expect(screen.queryByRole("button", { name: /County|Year/ })).toBeNull();
  if (block.kind === "embed") {
    expect(screen.getByTitle("Embed")).toBeVisible();
  } else {
    expect(screen.getByText("Kern")).toBeVisible();
  }
});
it.each(blocks)("shows no skipped line without a choice for $kind", (block) => {
  draw({ block, mode: "read", choices: {} });
  expect(screen.queryByText(/Not filtered by/)).toBeNull();
});
it("lets a typed table grow", () => {
  draw({ block: blocks[1]!, mode: "read", choices: {} });
  expect(screen.getByRole("region")).toHaveAttribute("data-grows");
});
it.each(blocks)("hides an unready $kind from readers", (block) => {
  const settings =
    block.kind === "embed" ? { url: "" } : { rows: [], hasHeaderRow: true };
  draw({
    block: { ...block, settings },
    mode: "read",
    choices: { County: { in: ["Kern"] } },
  });
  expect(screen.queryByRole("region")).toBeNull();
  expect(screen.queryByText(/Not filtered by/)).toBeNull();
});
it("offers the address in an unready embed editor", () => {
  draw({
    block: { ...blocks[0]!, settings: { url: "" } },
    mode: "edit",
    choices: {},
  });
  expect(screen.getByLabelText("URL")).toBeVisible();
});

it.each(
  blocks.flatMap((block) => {
    return (["edit", "read"] as const).map((mode) => {
      return { block, mode };
    });
  }),
)("shows one skipped choice for $block.kind in $mode", ({ block, mode }) => {
  draw({ block, mode, choices: { County: { in: ["Kern"] } } });
  expect(screen.getByText("Not filtered by County.")).toBeVisible();
});
