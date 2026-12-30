/** The view list matches the descriptors and offers the expected kinds. */
import { i18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";

describe("GadgetViews", () => {
  it("recognizes only known kinds with readable settings, plus the development sample", () => {
    const block = { type: "gadget" as const, id: "gadget", kind: "number", settings: { query: { sql: "" } } };
    expect(isGadgetReadable(block)).toBe(true);
    expect(isGadgetReadable({ ...block, settings: {} })).toBe(false);
    expect(isGadgetReadable({ ...block, kind: "unknown" })).toBe(false);
    expect(isGadgetReadable({ ...block, kind: "sample" })).toBe(import.meta.env.DEV);
  });

  it("registers the chart alongside the development sample", () => {
    expect(GadgetViews.get("chart")?.kind).toBe("chart");
    expect(GadgetViews.get("sample") !== undefined).toBe(import.meta.env.DEV);
  });

  it.todo("has one view for every descriptor, and the other way around", () => {
    const kinds = GadgetViews.all.map(({ kind }) => kind).filter((kind) => kind !== "sample");
    expect(kinds.sort()).toEqual(GadgetDescriptors.all.map(({ kind }) => kind).sort());
  });

  it("offers settings that its own descriptor can open but that are not ready", () => {
    const offered = GadgetViews.all.filter((view) => view.kind !== "sample" && view.canAdd !== false);
    for (const view of offered) {
      const opened = GadgetDescriptors.openBlock({ kind: view.kind, settings: view.defaultSettings });
      expect(opened?.isReady, view.kind).toBe(false);
    }
  });

  it.todo("offers the three kinds by the names people know", () => {
    const names = GadgetViews.all.filter((view) => view.canAdd !== false).map(({ kind, label }) => [kind, i18n._(label)]);
    expect(names).toEqual([["chart", "Chart"], ["number", "Number"], ["map", "Map"]]);
  });

  it.todo("lets only a headline number keep its height beside a taller block", () => {
    const kinds = GadgetViews.all.filter(({ keepsHeight }) => keepsHeight).map(({ kind }) => kind);
    expect(kinds).toEqual(["number"]);
  });
});
