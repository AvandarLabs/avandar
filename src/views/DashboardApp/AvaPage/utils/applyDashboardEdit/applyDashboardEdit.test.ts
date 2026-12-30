import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { CURRENT_SCHEMA_VERSION } from "@/views/DashboardApp/AvaPage/migrations/config";
import {
  applyDashboardEdit,
  type Placement,
} from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

type ContentItem = AvaPageData["content"][number];

function _makeHeading(options: { id: string; text: string }): ContentItem {
  return {
    type: "HeadingBlock",
    props: {
      id: options.id,
      text: options.text,
      level: 2,
      align: "left",
    },
  };
}

function _makeSection(id: string): ContentItem {
  return {
    type: "Section",
    props: {
      id,
      background: "subtle",
      maxWidth: "normal",
      padding: "md",
      content: [_makeHeading({ id: "nested-1", text: "Nested" })],
    },
  };
}

function _makePage(options: {
  content: ContentItem[];
  overrides?: Partial<AvaPageData["root"]["props"]>;
}): AvaPageData {
  return {
    root: {
      props: {
        title: "Original title",
        subtitle: "Sub",
        author: "Author",
        publishedAt: "",
        horizontalPadding: "md",
        verticalPadding: "md",
        containerMaxWidth: { unit: "%", value: 100 },
        theme: "ocean",
        typography: "system",
        isAuthorHidden: true,
        isPublishedAtHidden: true,
        isSubtitleHidden: false,
        isTitleHidden: true,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        ...options.overrides,
      },
    },
    content: options.content,
  };
}

function _ids(data: AvaPageData): string[] {
  return data.content.map(prop("props.id"));
}

function _placeOnAB(placement: Placement): string {
  const page = _makePage({
    content: [
      _makeHeading({ id: "A", text: "First" }),
      _makeHeading({ id: "B", text: "Second" }),
    ],
  });
  const result = applyDashboardEdit({
    data: page,
    edit: {
      kind: "insert",
      item: _makeHeading({ id: "X", text: "New" }),
      placement,
    },
  });
  return _ids(result.data).join("");
}

describe("applyDashboardEdit", () => {
  it.each<[Placement, string]>([
    [{ edge: "top", fallback: false }, "XAB"],
    [{ edge: "bottom", fallback: false }, "ABX"],
    [{ side: "before", anchorId: "B", ordinal: 2 }, "AXB"],
    [{ side: "after", anchorId: "B", ordinal: 2 }, "ABX"],
    [{ side: "before", anchorId: "A", ordinal: 1 }, "XAB"],
    [{ side: "after", anchorId: "A", ordinal: 1 }, "AXB"],
  ])("places a new item at %j", (placement, expected) => {
    expect(_placeOnAB(placement)).toBe(expected);
  });

  it("follows the stable anchor ID after a reorder instead of ordinal", () => {
    const reordered = _makePage({
      content: [
        _makeHeading({ id: "C", text: "Third" }),
        _makeHeading({ id: "B", text: "Second" }),
        _makeHeading({ id: "A", text: "First" }),
      ],
    });

    const afterEdit = applyDashboardEdit({
      data: reordered,
      edit: {
        kind: "insert",
        item: _makeHeading({ id: "new", text: "Inserted" }),
        placement: { side: "after", anchorId: "B", ordinal: 1 },
      },
    });

    expect(afterEdit.changed).toBe(true);
    expect(afterEdit.fallback).toBe(false);
    expect(_ids(afterEdit.data)).toEqual(["C", "B", "new", "A"]);
  });

  it("appends with fallback when the anchor was deleted", () => {
    const page = _makePage({
      content: [_makeHeading({ id: "A", text: "First" })],
    });

    const missing = applyDashboardEdit({
      data: page,
      edit: {
        kind: "insert",
        item: _makeHeading({ id: "new", text: "Inserted" }),
        placement: { side: "before", anchorId: "deleted", ordinal: 2 },
      },
    });

    expect(missing).toMatchObject({ changed: true, fallback: true });
    expect(_ids(missing.data)).toEqual(["A", "new"]);
  });

  it("appends with fallback when the anchor ID is duplicated", () => {
    const page = _makePage({
      content: [
        _makeHeading({ id: "dup", text: "One" }),
        _makeHeading({ id: "dup", text: "Two" }),
      ],
    });

    const duplicate = applyDashboardEdit({
      data: page,
      edit: {
        kind: "insert",
        item: _makeHeading({ id: "new", text: "Inserted" }),
        placement: { side: "before", anchorId: "dup", ordinal: 1 },
      },
    });

    expect(duplicate).toMatchObject({ changed: true, fallback: true });
    expect(_ids(duplicate.data)).toEqual(["dup", "dup", "new"]);
  });

  it("skips insertion when the new item ID already exists", () => {
    const page = _makePage({
      content: [_makeHeading({ id: "A", text: "First" })],
    });

    const result = applyDashboardEdit({
      data: page,
      edit: {
        kind: "insert",
        item: _makeHeading({ id: "A", text: "Duplicate" }),
        placement: { edge: "top", fallback: false },
      },
    });

    expect(result).toEqual({ data: page, changed: false, fallback: false });
  });

  it("skips insertion when the new item ID exists inside a nested block", () => {
    const page = _makePage({ content: [_makeSection("sec-1")] });

    const result = applyDashboardEdit({
      data: page,
      edit: {
        kind: "insert",
        item: _makeHeading({ id: "nested-1", text: "Duplicate" }),
        placement: { edge: "bottom", fallback: false },
      },
    });

    expect(result).toEqual({ data: page, changed: false, fallback: false });
  });

  it("renames root.props.title while preserving unrelated root settings and nested content", () => {
    const section = _makeSection("sec-1");
    const original = Object.freeze(
      _makePage({
        content: [section, _makeHeading({ id: "A", text: "First" })],
      }),
    );
    Object.freeze(original.content);
    Object.freeze(original.root);
    Object.freeze(original.root.props);

    const renamed = applyDashboardEdit({
      data: original,
      edit: { kind: "rename", title: "Applications" },
    });

    expect(renamed.changed).toBe(true);
    expect(renamed.fallback).toBe(false);
    expect(renamed.data.root.props?.title).toBe("Applications");
    expect(renamed.data.root.props?.isTitleHidden).toBe(true);
    expect(renamed.data.root.props?.theme).toBe("ocean");
    expect(renamed.data.root.props?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(renamed.data.content).toBe(original.content);
    expect(renamed.data.content[0]).toBe(section);
  });

  it("preserves object identity on an unchanged title", () => {
    const original = _makePage({
      content: [_makeHeading({ id: "A", text: "First" })],
    });

    const unchanged = applyDashboardEdit({
      data: original,
      edit: { kind: "rename", title: "Original title" },
    });

    expect(unchanged.data).toBe(original);
    expect(unchanged.changed).toBe(false);
    expect(unchanged.fallback).toBe(false);
  });
});
