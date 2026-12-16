import { describe, expect, it } from "vitest";
import { buildMentionMenuGroups } from "@/components/RichText/MentionMenu/buildMentionMenuGroups/buildMentionMenuGroups";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { GadgetSearchResult } from "@/clients/gadgets/searchGadgets/searchGadgets";

function _gadget({
  gadgetType,
  label,
}: {
  gadgetType: Gadget.Type;
  label: string;
}): GadgetSearchResult {
  return {
    ref: {
      gadgetType,
      gadgetId: "11111111-1111-4111-8111-111111111111",
      subId: gadgetType === "dashboard_tile" ? "DataViz-1" : null,
    },
    label,
    subLabel: undefined,
    hasLimitedAudience: false,
  };
}

describe("buildMentionMenuGroups", () => {
  it("puts people first, then gadgets by type in menu order, at most 5 each, hiding empty groups", () => {
    const groups = buildMentionMenuGroups({
      gadgets: [
        _gadget({ gadgetType: "individual", label: "Amara" }),
        _gadget({ gadgetType: "dashboard_tile", label: "Cases per week" }),
        _gadget({ gadgetType: "dashboard", label: "Measles" }),
        ...Array.from({ length: 7 }, (_, index) => {
          return _gadget({ gadgetType: "dataset", label: `Dataset ${index}` });
        }),
      ],
      people: [{ userId: "u1", displayName: "Bella", email: "b@example.org" }],
    });
    expect(
      groups.map((group) => {
        return group.key;
      }),
    ).toEqual(["people", "dashboards", "datasets", "cases"]);
    expect(
      groups[1]?.items.map((item) => {
        return item.label;
      }),
    ).toEqual(["Cases per week", "Measles"]);
    expect(groups[2]?.items).toHaveLength(5);
  });

  it("keeps the search rank inside Dashboards, so tiles are not pushed below every dashboard", () => {
    const groups = buildMentionMenuGroups({
      gadgets: [
        _gadget({ gadgetType: "dashboard", label: "Measles 1" }),
        _gadget({ gadgetType: "dashboard_tile", label: "Measles tile" }),
        ...Array.from({ length: 5 }, (_, index) => {
          return _gadget({
            gadgetType: "dashboard",
            label: `Measles ${index + 2}`,
          });
        }),
      ],
      people: [],
    });
    expect(
      groups[0]?.items.map((item) => {
        return item.label;
      }),
    ).toEqual([
      "Measles 1",
      "Measles tile",
      "Measles 2",
      "Measles 3",
      "Measles 4",
    ]);
  });

  it("shows a person's email and a gadget's sub-label as the detail line", () => {
    const groups = buildMentionMenuGroups({
      gadgets: [
        {
          ..._gadget({ gadgetType: "dashboard_tile", label: "Cases per week" }),
          subLabel: "Measles by borough",
        },
      ],
      people: [{ userId: "u1", displayName: "Bella", email: "b@example.org" }],
    });
    expect(
      groups.flatMap((group) => {
        return group.items.map((item) => {
          return item.detail;
        });
      }),
    ).toEqual(["b@example.org", "Measles by borough"]);
  });

  it("gives every item a distinct option id, even two tiles of one dashboard", () => {
    const groups = buildMentionMenuGroups({
      gadgets: [
        _gadget({ gadgetType: "dashboard_tile", label: "Cases per week" }),
        {
          ..._gadget({ gadgetType: "dashboard_tile", label: "Cases by age" }),
          ref: {
            ..._gadget({ gadgetType: "dashboard_tile", label: "" }).ref,
            subId: "DataViz-2",
          },
        },
        _gadget({ gadgetType: "dashboard", label: "Measles" }),
      ],
      people: [],
    });
    const ids = groups.flatMap((group) => {
      return group.items.map((item) => {
        return item.id;
      });
    });
    expect(new Set(ids).size).toBe(3);
  });

  it("shows at most five people", () => {
    const people = Array.from({ length: 8 }, (_, index) => {
      return {
        userId: String(index),
        displayName: `Person ${index}`,
        email: `p${index}@example.org`,
      };
    });
    const [peopleGroup] = buildMentionMenuGroups({ gadgets: [], people });
    expect(peopleGroup?.items).toHaveLength(5);
  });

  it("returns no groups when nothing matches", () => {
    expect(buildMentionMenuGroups({ gadgets: [], people: [] })).toEqual([]);
  });
});
