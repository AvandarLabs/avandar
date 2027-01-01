// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { WidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";

let registry: WidgetHostRegistry | undefined;

afterEach(() => {
  registry?.clearParked();
  registry = undefined;
});

/** One object for all, as the editor keeps settings nobody changed. */
const SETTINGS = { place: "county" };

function _makeBlock(id: string): DataPageDocument.GadgetBlock {
  return { type: "gadget", id, kind: "map", settings: SETTINGS };
}

function _createRegistry(maxParkedHosts = 2): WidgetHostRegistry {
  registry = createWidgetHostRegistry({ maxParkedHosts });
  return registry;
}

describe("createWidgetHostRegistry", () => {
  it("keeps five deleted gadgets by default", async () => {
    const hosts = createWidgetHostRegistry({});
    registry = hosts;
    const parent = document.createElement("div");
    ["a", "b", "c", "d", "e", "f"].forEach((id) => {
      hosts.attach({ block: _makeBlock(id), parent });
      hosts.detach({ id, parent });
    });
    await Promise.resolve();

    expect(
      hosts.getSnapshot().map(({ block }) => {
        return block.id;
      }),
    ).toEqual(["b", "c", "d", "e", "f"]);
  });

  it("keeps all host elements when more than five gadgets detach and reattach in one turn", async () => {
    const hosts = createWidgetHostRegistry({});
    registry = hosts;
    const gadgets = ["a", "b", "c", "d", "e", "f"].map((id) => {
      const oldParent = document.createElement("div");
      const newParent = document.createElement("div");
      const element = hosts.attach({
        block: _makeBlock(id),
        parent: oldParent,
      });
      const input = element.appendChild(document.createElement("input"));
      input.value = `Selected ${id}`;
      return { id, oldParent, newParent, element };
    });
    gadgets.forEach(({ id, oldParent }) => {
      hosts.detach({ id, parent: oldParent });
    });
    const moved = gadgets.map(({ id, newParent }) => {
      return hosts.attach({ block: _makeBlock(id), parent: newParent });
    });
    await Promise.resolve();

    gadgets.forEach(({ id, element, newParent }, index) => {
      expect(moved[index]).toBe(element);
      expect(element.parentElement).toBe(newParent);
      expect(element.querySelector("input")?.value).toBe(`Selected ${id}`);
    });
    expect(
      hosts.getSnapshot().map(({ block }) => {
        return block.id;
      }),
    ).toEqual(["a", "b", "c", "d", "e", "f"]);
  });

  it("notifies subscribers with the trimmed snapshot after genuine deletions", async () => {
    const hosts = _createRegistry(1);
    const parent = document.createElement("div");
    ["a", "b"].forEach((id) => {
      hosts.attach({ block: _makeBlock(id), parent });
    });
    await Promise.resolve();
    const snapshots: string[][] = [];
    hosts.subscribe(() => {
      snapshots.push(
        hosts.getSnapshot().map(({ block }) => {
          return block.id;
        }),
      );
    });
    ["a", "b"].forEach((id) => {
      hosts.detach({ id, parent });
    });
    await Promise.resolve();

    expect(snapshots).toEqual([["b"]]);
  });

  it("moves the same element when a block is redrawn elsewhere", () => {
    const hosts = _createRegistry();
    const oldParent = document.createElement("div");
    const newParent = document.createElement("div");
    const element = hosts.attach({ block: _makeBlock("a"), parent: oldParent });

    const movedElement = hosts.attach({
      block: _makeBlock("a"),
      parent: newParent,
    });
    hosts.detach({ id: "a", parent: oldParent });

    expect(movedElement).toBe(element);
    expect(element.parentElement).toBe(newParent);
  });

  it("publishes no widget update when an unchanged gadget moves", async () => {
    const hosts = _createRegistry();
    const oldParent = document.createElement("div");
    const newParent = document.createElement("div");
    hosts.attach({ block: _makeBlock("a"), parent: oldParent });
    await Promise.resolve();
    const onChange = vi.fn();
    hosts.subscribe(onChange);

    hosts.attach({ block: _makeBlock("a"), parent: newParent });
    await Promise.resolve();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("gives back the same element when a deleted block is restored", () => {
    const hosts = _createRegistry();
    const parent = document.createElement("div");
    const element = hosts.attach({ block: _makeBlock("a"), parent });
    hosts.detach({ id: "a", parent });

    expect(hosts.attach({ block: _makeBlock("a"), parent })).toBe(element);
  });

  it("keeps every gadget of a page that is drawn again at once", async () => {
    const hosts = createWidgetHostRegistry();
    registry = hosts;
    const parent = document.createElement("div");
    const blocks = ["a", "b", "c", "d", "e", "f", "g"].map(_makeBlock);
    const attachAll = () => {
      return blocks.map((block) => {
        return hosts.attach({ block, parent });
      });
    };
    const before = attachAll();

    // The editor removes every block's view, then draws each again.
    blocks.forEach(({ id }) => {
      hosts.detach({ id, parent });
    });
    const after = attachAll();
    await Promise.resolve();

    expect(
      after.filter((element, index) => {
        return element === before[index];
      }),
    ).toHaveLength(7);
  });

  it("drops the block deleted longest ago once too many are kept", async () => {
    const hosts = _createRegistry(1);
    const parent = document.createElement("div");
    ["a", "b"].forEach((id) => {
      hosts.attach({ block: _makeBlock(id), parent });
      hosts.detach({ id, parent });
    });
    await Promise.resolve();

    expect(
      hosts.getSnapshot().map((host) => {
        return host.block.id;
      }),
    ).toEqual(["b"]);
  });

  it("keeps gadgets on the page when those set aside are dropped", () => {
    const hosts = _createRegistry();
    const parent = document.createElement("div");
    ["a", "b"].forEach((id) => {
      hosts.attach({ block: _makeBlock(id), parent });
    });
    hosts.detach({ id: "a", parent });

    hosts.clearParked();

    expect(
      hosts.getSnapshot().map(({ block }) => {
        return block.id;
      }),
    ).toEqual(["b"]);
  });

  it("keeps a widget's scroll position when its block moves", async () => {
    const hosts = _createRegistry();
    const [oldParent, newParent] = [0, 1].map(() => {
      return document.body.appendChild(document.createElement("div"));
    });
    const element = hosts.attach({
      block: _makeBlock("a"),
      parent: oldParent!,
    });
    const table = element.appendChild(document.createElement("div"));
    table.scrollTop = 120;
    // The browser does this when an element is reattached.
    const appendChild = newParent!.appendChild.bind(newParent);
    newParent!.appendChild = (child) => {
      table.scrollTop = 0;
      return appendChild(child);
    };

    hosts.attach({ block: _makeBlock("a"), parent: newParent! });
    await Promise.resolve();

    expect(table.scrollTop).toBe(120);
  });

  it("tells its listeners only about a block that changed", async () => {
    const hosts = _createRegistry();
    hosts.attach({
      block: _makeBlock("a"),
      parent: document.createElement("div"),
    });
    await Promise.resolve();
    const onChange = vi.fn();
    hosts.subscribe(onChange);

    hosts.update(_makeBlock("a"));
    await Promise.resolve();
    expect(onChange).not.toHaveBeenCalled();

    hosts.update({ ..._makeBlock("a"), name: "Cases" });
    await Promise.resolve();
    expect(onChange).toHaveBeenCalledOnce();
    expect(hosts.getSnapshot()[0]?.block.name).toBe("Cases");
  });
});
