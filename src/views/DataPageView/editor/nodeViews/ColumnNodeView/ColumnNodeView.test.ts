// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { ColumnNodeView } from "@/views/DataPageView/editor/nodeViews/ColumnNodeView/ColumnNodeView";

it("keeps the column identity in its DOM as the node changes", () => {
  const type = {};
  const node = { type, attrs: { id: "first" } };
  const render = ColumnNodeView.create({
    interactions: createPageInteractions(),
  });
  const result = render({
    node,
    view: {},
    getPos: () => {
      return 0;
    },
  } as never);
  const dom = result.dom as HTMLElement;
  expect(dom.dataset.tileId).toBe("first");
  expect(
    result.update?.(
      { type, attrs: { id: "second" } } as never,
      [],
      {} as never,
    ),
  ).toBe(true);
  expect(dom.dataset.tileId).toBe("second");
  result.update?.({ type, attrs: { id: null } } as never, [], {} as never);
  expect(dom.dataset.tileId).toBe("null");
});

it("updates gap values on mount, undo, equal widths, and becoming editable", async () => {
  const { Editor } = await import("@tiptap/core");
  const { createDataPageExtensions } =
    await import("@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions");
  const { LayoutStyles } =
    await import("@/views/DataPageView/editor/LayoutStyles/LayoutStyles");
  const { LayoutPages } =
    await import("@/views/DataPageView/layout/fixtures/LayoutPages");
  const { BlockSizes } =
    await import("@/views/DataPageView/layout/BlockSizes/BlockSizes");
  const { createWidgetHostRegistry } =
    await import("@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry");
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    content: LayoutPages.make([{ row: [["a"], ["b"]] }]).toJSON(),
    extensions: createDataPageExtensions({
      interactions: createPageInteractions(),
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
      widgetHosts: createWidgetHostRegistry(),
    }),
  });
  try {
    const gap = element.querySelectorAll('[role="separator"]')[1]!;
    const check = ({ now, text }: { now: string; text: string }) => {
      expect(gap.getAttribute("aria-valuenow")).toBe(now);
      expect(gap.getAttribute("aria-valuetext")).toBe(text);
    };
    await Promise.resolve();
    check({ now: "50", text: "1/2 and 1/2" });
    gap.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    check({ now: "67", text: "2/3 and 1/3" });
    editor.commands.undo();
    await Promise.resolve();
    check({ now: "50", text: "1/2 and 1/2" });
    gap.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    LayoutStyles.commit(editor.view, {
      changes: BlockSizes.getEqualWidthChanges(editor.state.doc, 0),
    });
    await Promise.resolve();
    check({ now: "50", text: "1/2 and 1/2" });
    editor.setEditable(false);
    gap.removeAttribute("aria-valuenow");
    gap.removeAttribute("aria-valuetext");
    editor.setEditable(true);
    await Promise.resolve();
    check({ now: "50", text: "1/2 and 1/2" });
  } finally {
    editor.destroy();
    element.remove();
  }
});

it.each(["ltr", "rtl"] as const)(
  "keeps all gaps in a three-column row current across resize, undo, redo, and equal widths (%s)",
  async (direction) => {
    const { Editor } = await import("@tiptap/core");
    const { createDataPageExtensions } =
      await import("@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions");
    const { LayoutStyles } =
      await import("@/views/DataPageView/editor/LayoutStyles/LayoutStyles");
    const { LayoutPages } =
      await import("@/views/DataPageView/layout/fixtures/LayoutPages");
    const { BlockSizes } =
      await import("@/views/DataPageView/layout/BlockSizes/BlockSizes");
    const { createWidgetHostRegistry } =
      await import("@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry");
    const element = document.createElement("div");
    document.body.append(element);
    const editor = new Editor({
      element,
      content: LayoutPages.make([{ row: [["a"], ["b"], ["c"]] }]).toJSON(),
      extensions: createDataPageExtensions({
        interactions: createPageInteractions(),
        onEnterGadget: () => {
          return false;
        },
        onEnterTitle: () => {},
        widgetHosts: createWidgetHostRegistry(),
      }),
    });
    editor.view.dom.style.direction = direction;
    try {
      const gaps = element.querySelectorAll<HTMLElement>('[role="separator"]');
      const gap1 = gaps[1]!;
      const gap2 = gaps[2]!;
      const check = (text: string) => {
        expect(gap2.getAttribute("aria-valuenow")).toBe("67");
        expect(gap2.getAttribute("aria-valuetext")).toBe(text);
      };
      await Promise.resolve();
      check("1/3 and 1/3");
      gap1.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: direction === "rtl" ? "ArrowLeft" : "ArrowRight",
          bubbles: true,
        }),
      );
      await Promise.resolve();
      check("17% and 1/3");
      gap2.focus();
      editor.commands.undo();
      await Promise.resolve();
      expect(document.activeElement).toBe(gap2);
      check("1/3 and 1/3");
      editor.commands.redo();
      await Promise.resolve();
      check("17% and 1/3");
      LayoutStyles.commit(editor.view, {
        changes: BlockSizes.getEqualWidthChanges(editor.state.doc, 0),
      });
      await Promise.resolve();
      check("1/3 and 1/3");
    } finally {
      editor.destroy();
      element.remove();
    }
  },
);
