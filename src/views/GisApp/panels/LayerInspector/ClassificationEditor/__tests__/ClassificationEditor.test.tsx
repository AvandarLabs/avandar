import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { ClassificationEditor } from "../ClassificationEditor";
import {
  createGraduatedLayer,
  withGraduatedColor,
} from "./ClassificationEditor.testFixtures";

const boundarySourceState = vi.hoisted(() => {
  return { options: [] as unknown[] };
});

vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetLookup: () => {
        return { datasetIds: new Set(), isResolved: true };
      },
    },
  };
});

vi.mock(
  "@/views/GisApp/panels/LayerInspector/DataSection/useBoundarySourceOptions/useBoundarySourceOptions",
  () => {
    return {
      useBoundarySourceOptions: () => {
        return { options: boundarySourceState.options, isLoading: false };
      },
    };
  },
);

describe("ClassificationEditor", () => {
  it("names a reversed preset in the color ramp select", () => {
    boundarySourceState.options = [];
    const layer = withGraduatedColor(createGraduatedLayer(), {
      ramp: ["#08306b", "#2171b5", "#6baed6", "#bdd7e7", "#eff3ff"],
    });
    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Color ramp" })).toHaveValue(
      "Blue",
    );
  });

  it("shows custom colors when the ramp matches no preset", () => {
    boundarySourceState.options = [];
    const layer = withGraduatedColor(createGraduatedLayer(), {
      ramp: ["#d7301f", "#bdd7e7", "#6baed6", "#2171b5", "#08306b"],
    });
    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    const rampSelect = screen.getByRole("combobox", { name: "Color ramp" });
    expect(rampSelect).toHaveValue("");
    expect(rampSelect).toHaveAttribute("placeholder", "Custom colors");
  });

  it("fills every class from the picked red preset", () => {
    boundarySourceState.options = [];
    const layer = createGraduatedLayer();
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Color ramp" }));
    fireEvent.click(screen.getByRole("option", { name: "Red", hidden: true }));

    const updated = onLayerChange.mock.calls[0]![0](layer);
    expect(updated.symbology.color.ramp).toEqual([
      "#fee5d9",
      "#fcae91",
      "#fb6a4a",
      "#de2d26",
      "#a50f15",
    ]);
  });

  it("reverses the class colors from the Reverse colors button", () => {
    boundarySourceState.options = [];
    const layer = createGraduatedLayer();
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Reverse colors" }));

    const updated = onLayerChange.mock.calls[0]![0](layer);
    expect(updated.symbology.color.ramp).toEqual([
      "#08306b",
      "#2171b5",
      "#6baed6",
      "#bdd7e7",
      "#eff3ff",
    ]);
  });

  it("shows labeled graduated controls and an accessible histogram", () => {
    boundarySourceState.options = [];
    render(
      <ClassificationEditor
        layer={createGraduatedLayer()}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Classification" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Color mode" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Method" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Normalize by" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Value distribution")).toBeInTheDocument();
    expect(
      screen.getByRole("slider", { name: "Break 1 of 1, 10" }),
    ).toBeInTheDocument();
  });

  it("moves a break one bin with ArrowRight and switches to Manual", () => {
    const layer = createGraduatedLayer();
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowRight" });
    const updated = onLayerChange.mock.calls[0]![0](layer);
    expect(updated.symbology.color).toMatchObject({
      classification: { method: "manual", breaks: [11] },
    });
  });

  it("shows one label input per class", () => {
    boundarySourceState.options = [];
    render(
      <ClassificationEditor
        layer={createGraduatedLayer()}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(
      screen.getAllByRole("textbox", { name: /^Class \d label$/ }),
    ).toHaveLength(5);
  });

  it("shows the generated interval as a class label placeholder", () => {
    boundarySourceState.options = [];
    render(
      <ClassificationEditor
        layer={createGraduatedLayer()}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("textbox", { name: "Class 1 label" }),
    ).toHaveAttribute("placeholder", "< 10");
  });

  it("writes a typed label to its class", () => {
    boundarySourceState.options = [];
    const layer = createGraduatedLayer();
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Class 2 label" }), {
      target: { value: "95% or above" },
    });

    const updated = onLayerChange.mock.calls[0]![0](layer);
    expect(updated.symbology.color.classLabels).toEqual([
      undefined,
      "95% or above",
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("writes a picked swatch color to its class", async () => {
    boundarySourceState.options = [];
    const layer = createGraduatedLayer();
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Class 1 color" }));
    fireEvent.click(await screen.findByRole("button", { name: "#d7301f" }));

    const updated = onLayerChange.mock.calls.at(-1)![0](layer);
    expect(updated.symbology.color.ramp).toEqual([
      "#d7301f",
      "#bdd7e7",
      "#6baed6",
      "#2171b5",
      "#08306b",
    ]);
  });

  it("stores a typed percent as a fraction when every value is a fraction", () => {
    boundarySourceState.options = [];
    const layer = createGraduatedLayer();
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        classifiedValueDomain={[0.62, 1]}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.change(
      screen.getByRole("textbox", { name: "Highlight values below" }),
      { target: { value: "95" } },
    );

    const updated = onLayerChange.mock.calls.at(-1)![0](layer);
    expect(updated.symbology.color).toMatchObject({
      classification: { method: "manual", breaks: [0.95] },
      ramp: ["#d7301f", "#d9d9d9"],
      classLabels: ["Below 95%", "95% or above"],
    });
  });

  it("stores a typed percent without float drift", () => {
    boundarySourceState.options = [];
    const layer = createGraduatedLayer();
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        classifiedValueDomain={[0.1, 1]}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.change(
      screen.getByRole("textbox", { name: "Highlight values below" }),
      { target: { value: "33.3" } },
    );

    const updated = onLayerChange.mock.calls.at(-1)![0](layer);
    expect(updated.symbology.color.classification.breaks).toEqual([0.333]);
  });

  it("stores the typed number as is when values are not fractions", () => {
    boundarySourceState.options = [];
    const layer = createGraduatedLayer();
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        classifiedValueDomain={[3, 410]}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.change(
      screen.getByRole("textbox", { name: "Highlight values below" }),
      { target: { value: "100" } },
    );

    const updated = onLayerChange.mock.calls.at(-1)![0](layer);
    expect(updated.symbology.color).toMatchObject({
      classification: { method: "manual", breaks: [100] },
      classLabels: ["Below 100", "100 or above"],
    });
  });
});
