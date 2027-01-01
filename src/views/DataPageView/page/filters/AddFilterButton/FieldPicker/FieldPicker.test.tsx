import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@/test-utils";
import { makeStubDataSource } from "@/views/DataPageView/gadgets/data/makeStubDataSource.testUtils";
import { FieldPicker } from "@/views/DataPageView/page/filters/AddFilterButton/FieldPicker/FieldPicker";

const A = "00000000-0000-4000-8000-000000000001";
const listed = vi.hoisted(() => {
  return { datasets: [] as object[] };
});

vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return {
    useSetupDatasets: () => {
      return listed.datasets;
    },
  };
});
vi.mock(
  "@/views/DataPageView/page/filters/useFieldValues/useFieldValues",
  () => {
    return {
      useFieldValues: () => {
        return { values: [] };
      },
    };
  },
);

beforeEach(() => {
  listed.datasets = [];
});

it("moves focus to the search box when many fields arrive after it opens", () => {
  const data = makeStubDataSource({
    load: async () => {
      return { status: "empty" };
    },
  });
  // A new element each time, so that rendering again reads the fields again.
  const picker = () => {
    return (
      <FieldPicker
        heading="Filter this page by"
        data={data}
        sources={{ datasetIds: [A], caseTypeIds: [], mapIds: [] }}
        onPick={vi.fn()}
      />
    );
  };
  const view = render(picker());
  (view.baseElement.querySelector("[tabindex]") as HTMLElement).focus();

  listed.datasets = [
    {
      id: A,
      name: "Cases",
      columns: Array.from({ length: 9 }, (_, index) => {
        return {
          name: `field_${index}`,
          dataType: "varchar",
          detectedDataType: "VARCHAR",
        };
      }),
    },
  ];
  view.rerender(picker());

  expect(screen.getByRole("combobox", { name: "Search fields" })).toHaveFocus();
});
