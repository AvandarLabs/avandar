/** The view list matches the descriptors and offers the expected kinds. */
import { i18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";

describe("GadgetViews", () => {
  it("recognizes only known kinds with readable settings, plus the development sample", () => {
    const block = {
      type: "gadget" as const,
      id: "gadget",
      kind: "number",
      settings: { query: { sql: "" } },
    };
    expect(isGadgetReadable(block)).toBe(true);
    expect(isGadgetReadable({ ...block, settings: {} })).toBe(false);
    expect(isGadgetReadable({ ...block, kind: "unknown" })).toBe(false);
    expect(isGadgetReadable({ ...block, kind: "sample" })).toBe(
      import.meta.env.DEV,
    );
  });

  it("registers the chart alongside the development sample", () => {
    expect(GadgetViews.get("chart")?.kind).toBe("chart");
    expect(GadgetViews.get("sample") !== undefined).toBe(import.meta.env.DEV);
  });

  it("has one view for every descriptor, and the other way around", () => {
    const kinds = GadgetViews.all
      .map(({ kind }) => {
        return kind;
      })
      .filter((kind) => {
        return kind !== "sample";
      });
    expect(kinds.sort()).toEqual(
      GadgetDescriptors.all
        .map(({ kind }) => {
          return kind;
        })
        .sort(),
    );
  });

  it("offers settings that its own descriptor can open but that are not ready", () => {
    const offered = GadgetViews.all.filter((view) => {
      return view.kind !== "sample" && view.canAdd !== false;
    });
    offered.forEach((view) => {
      const opened = GadgetDescriptors.openBlock({
        kind: view.kind,
        settings: view.defaultSettings,
      });
      expect(opened?.isReady, view.kind).toBe(false);
    });
  });

  it("offers the three kinds by the names people know", () => {
    const names = GadgetViews.all
      .filter((view) => {
        return view.canAdd !== false;
      })
      .map(({ kind, label }) => {
        return [kind, i18n._(label)];
      });
    expect(names).toEqual([
      ["chart", "Chart"],
      ["number", "Number"],
      ["map", "Map"],
    ]);
  });

  it("lets only a headline number keep its height beside a taller block", () => {
    const kinds = GadgetViews.all
      .filter(({ keepsHeight }) => {
        return keepsHeight;
      })
      .map(({ kind }) => {
        return kind;
      });
    expect(kinds).toEqual(["number"]);
  });
});
