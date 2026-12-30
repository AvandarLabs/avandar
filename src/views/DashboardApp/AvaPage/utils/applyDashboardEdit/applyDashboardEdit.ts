import { hasBlockIdInDocument } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/inspectDocumentForMapCardHelpers";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/** Resolved top-level placement for a dashboard block insertion. */
export type Placement =
  | { readonly edge: "top" | "bottom"; readonly fallback: boolean }
  | {
      readonly side: "before" | "after";
      readonly anchorId: string;
      readonly ordinal: number;
    };

/** A validated dashboard edit ready to apply to an `AvaPageData` document. */
export type DashboardEdit =
  | { readonly kind: "rename"; readonly title: string }
  | {
      readonly kind: "insert";
      readonly item: AvaPageData["content"][number];
      readonly placement: Placement;
    };

type ApplyDashboardEditResult = {
  data: AvaPageData;
  changed: boolean;
  fallback: boolean;
};

function _applyRename(options: {
  data: AvaPageData;
  title: string;
}): ApplyDashboardEditResult {
  const { data, title } = options;
  const currentProps = data.root.props;
  if (currentProps?.title === title) {
    return { data, changed: false, fallback: false };
  }
  return {
    data: {
      ...data,
      root: {
        ...data.root,
        props: currentProps
          ? { ...currentProps, title }
          : ({ title } as AvaPageData["root"]["props"]),
      },
    },
    changed: true,
    fallback: false,
  };
}

function _insertRelative(options: {
  data: AvaPageData;
  item: AvaPageData["content"][number];
  anchorId: string;
  side: "before" | "after";
}): ApplyDashboardEditResult {
  const { data, item, anchorId, side } = options;
  const matchingIndices = data.content.flatMap((existing, index) => {
    return existing.props.id === anchorId ? [index] : [];
  });
  if (matchingIndices.length !== 1) {
    return {
      data: { ...data, content: [...data.content, item] },
      changed: true,
      fallback: true,
    };
  }
  const anchorIndex = matchingIndices[0] ?? 0;
  const insertIndex = side === "before" ? anchorIndex : anchorIndex + 1;
  const content = [
    ...data.content.slice(0, insertIndex),
    item,
    ...data.content.slice(insertIndex),
  ];
  return { data: { ...data, content }, changed: true, fallback: false };
}

function _applyInsert(options: {
  data: AvaPageData;
  item: AvaPageData["content"][number];
  placement: Placement;
}): ApplyDashboardEditResult {
  const { data, item, placement } = options;
  const alreadyPresent = hasBlockIdInDocument({
    document: data,
    blockId: item.props.id,
  });
  if (alreadyPresent) {
    return { data, changed: false, fallback: false };
  }
  if ("edge" in placement) {
    const content =
      placement.edge === "top"
        ? [item, ...data.content]
        : [...data.content, item];
    return {
      data: { ...data, content },
      changed: true,
      fallback: placement.fallback,
    };
  }
  return _insertRelative({
    data,
    item,
    anchorId: placement.anchorId,
    side: placement.side,
  });
}

/**
 * Applies a dashboard rename or top-level block insertion immutably to
 * `AvaPageData`.
 *
 * Use in the dashboard editor reducer and saved-dashboard confirmation flows
 * so every path shares identical placement and fallback behavior.
 */
export function applyDashboardEdit(
  options: Readonly<{ data: AvaPageData; edit: DashboardEdit }>,
): ApplyDashboardEditResult {
  return options.edit.kind === "rename"
    ? _applyRename({ data: options.data, title: options.edit.title })
    : _applyInsert({
        data: options.data,
        item: options.edit.item,
        placement: options.edit.placement,
      });
}
