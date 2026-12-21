import { act, renderHook } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { CURRENT_SCHEMA_VERSION } from "@/views/DashboardApp/AvaPage/migrations/config";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { useDashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const DASH_A = "11111111-1111-4111-8111-111111111111";
const DASH_B = "22222222-2222-4222-8222-222222222222";

type ContentItem = AvaPageData["content"][number];

function _makeHeading(options: { id: string; text: string }): ContentItem {
  return {
    type: "HeadingBlock",
    props: { id: options.id, text: options.text, level: 2, align: "left" },
  };
}

function _makePage(options?: {
  title?: string;
  content?: ContentItem[];
}): AvaPageData {
  return {
    root: {
      props: {
        title: options?.title ?? "Original",
        subtitle: "",
        author: "",
        publishedAt: "",
        horizontalPadding: "md",
        verticalPadding: "md",
        containerMaxWidth: { unit: "%", value: 100 },
        theme: "default",
        typography: "system",
        isAuthorHidden: true,
        isPublishedAtHidden: true,
        isSubtitleHidden: true,
        isTitleHidden: false,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    },
    content: options?.content ?? [_makeHeading({ id: "original", text: "One" })],
  };
}

function _ids(data: AvaPageData | undefined): string[] {
  return (data?.content ?? []).map((item) => {
    return item.props.id;
  });
}

function _renderBridge(initialPathname: string) {
  return renderHook(
    () => {
      return {
        bridge: useDashboardEditBridge(),
        state: DashboardEditorStateManager.useState(),
        dispatch: DashboardEditorStateManager.useDispatch(),
      };
    },
    {
      initialProps: { pathname: initialPathname },
      wrapper: ({
        children,
        pathname = initialPathname,
      }: {
        children: ReactNode;
        pathname?: string;
      }) => {
        return (
          <StrictMode>
            <DashboardEditorStateManager.Provider>
              <DashboardEditBridge pathname={pathname}>
                {children}
              </DashboardEditBridge>
            </DashboardEditorStateManager.Provider>
          </StrictMode>
        );
      },
    },
  );
}

describe("dashboardEditDelivery", () => {
  it("folds buffered edits in arrival order across mount and StrictMode registration", async () => {
    const { result } = _renderBridge(`/acme/dashboards/edit/${DASH_A}`);
    const route = result.current.bridge.getRoute();
    expect(route.dashboardId).toBe(DASH_A);

    let firstPromise: Promise<string> | undefined;
    let renamePromise: Promise<string> | undefined;
    let secondPromise: Promise<string> | undefined;

    act(() => {
      firstPromise = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "p-1",
        edit: {
          kind: "insert",
          item: _makeHeading({ id: "older", text: "Older" }),
          placement: { edge: "top", fallback: false },
        },
        isCurrent: () => {
          return true;
        },
      });
      renamePromise = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "p-rename",
        edit: { kind: "rename", title: "Applications" },
        isCurrent: () => {
          return true;
        },
      });
      secondPromise = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "p-2",
        edit: {
          kind: "insert",
          item: _makeHeading({ id: "newer", text: "Newer" }),
          placement: { edge: "top", fallback: false },
        },
        isCurrent: () => {
          return true;
        },
      });
    });

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: DASH_A,
        editorData: _makePage(),
      });
      // StrictMode cleanup and immediate re-register
      result.current.dispatch.setActiveDashboard(undefined);
      result.current.dispatch.setActiveDashboard({
        dashboardId: DASH_A,
        editorData: _makePage(),
      });
    });

    await expect(firstPromise).resolves.toBe("applied");
    await expect(renamePromise).resolves.toBe("applied");
    await expect(secondPromise).resolves.toBe("applied");
    expect(_ids(result.current.state.editorData)).toEqual([
      "newer",
      "older",
      "original",
    ]);
    expect(result.current.state.editorData?.root.props?.title).toBe(
      "Applications",
    );
  });

  it("does not replay a rename after manual title change and leaves a clean draft clean on no-op", async () => {
    const { result } = _renderBridge(`/acme/dashboards/edit/${DASH_A}`);
    const route = result.current.bridge.getRoute();

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: DASH_A,
        editorData: _makePage({ title: "Original" }),
      });
    });

    const beforeRevision = result.current.state.editorRevision;
    let noOpPromise: Promise<string> | undefined;
    act(() => {
      noOpPromise = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "noop-1",
        edit: { kind: "rename", title: "Original" },
        isCurrent: () => {
          return true;
        },
      });
    });
    await expect(noOpPromise).resolves.toBe("unchanged");
    expect(result.current.state.editorRevision).toBe(beforeRevision);
    expect(result.current.state.hasUnsavedChanges).toBe(false);

    let renamePromise: Promise<string> | undefined;
    act(() => {
      renamePromise = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "rename-1",
        edit: { kind: "rename", title: "Applications" },
        isCurrent: () => {
          return true;
        },
      });
    });
    await expect(renamePromise).resolves.toBe("applied");

    // User manually renames to "Manual"
    act(() => {
      result.current.dispatch.updateEditorData({
        ...result.current.state.editorData!,
        root: {
          ...result.current.state.editorData!.root,
          props: {
            ...result.current.state.editorData!.root.props!,
            title: "Manual",
          },
        },
      });
    });

    // Duplicate delivery of rename-1 must not replay over "Manual"
    let duplicatePromise: Promise<string> | undefined;
    act(() => {
      duplicatePromise = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "rename-1",
        edit: { kind: "rename", title: "Applications" },
        isCurrent: () => {
          return true;
        },
      });
    });
    await expect(duplicatePromise).resolves.toBe("applied");
    expect(result.current.state.editorData?.root.props?.title).toBe("Manual");
  });

  it("rejects an old visit to A after navigating A -> B -> A", async () => {
    let pathname = `/acme/dashboards/edit/${DASH_A}`;
    const { result, rerender } = renderHook(
      () => {
        return {
          bridge: useDashboardEditBridge(),
          state: DashboardEditorStateManager.useState(),
          dispatch: DashboardEditorStateManager.useDispatch(),
        };
      },
      {
        wrapper: ({ children }: { children: ReactNode }) => {
          return (
            <DashboardEditorStateManager.Provider>
              <DashboardEditBridge pathname={pathname}>
                {children}
              </DashboardEditBridge>
            </DashboardEditorStateManager.Provider>
          );
        },
      },
    );

    const firstVisitA = result.current.bridge.getRoute();
    expect(firstVisitA.dashboardId).toBe(DASH_A);

    // Navigate A -> B -> A
    pathname = `/acme/dashboards/edit/${DASH_B}`;
    rerender();
    pathname = `/acme/dashboards/edit/${DASH_A}`;
    rerender();

    const secondVisitA = result.current.bridge.getRoute();
    expect(secondVisitA.dashboardId).toBe(DASH_A);
    expect(secondVisitA.epoch).toBeGreaterThan(firstVisitA.epoch);

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: DASH_A,
        editorData: _makePage({ title: "Fresh A" }),
      });
    });

    const lateA = await result.current.bridge.submit({
      dashboardId: DASH_A,
      epoch: firstVisitA.epoch,
      pendingId: "late-from-first-A",
      edit: { kind: "rename", title: "Stale Title" },
      isCurrent: () => {
        return true;
      },
    });

    expect(lateA).toBe("stale");
    expect(result.current.state.editorData?.root.props?.title).toBe("Fresh A");
  });

  it("reports fallback when a buffered relative anchor is missing on mounted content", async () => {
    const { result } = _renderBridge(`/acme/dashboards/edit/${DASH_A}`);
    const route = result.current.bridge.getRoute();

    let buffered: Promise<string> | undefined;
    act(() => {
      buffered = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "missing-anchor",
        edit: {
          kind: "insert",
          item: _makeHeading({ id: "inserted", text: "New" }),
          placement: { side: "before", anchorId: "gone-id", ordinal: 1 },
        },
        isCurrent: () => {
          return true;
        },
      });
    });

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: DASH_A,
        editorData: _makePage(),
      });
    });

    await expect(buffered).resolves.toBe("fallback");
    expect(_ids(result.current.state.editorData)).toEqual([
      "original",
      "inserted",
    ]);
    expect(
      result.current.bridge.getReceipt?.({
        epoch: route.epoch,
        pendingId: "missing-anchor",
      })?.blockCountAfter,
    ).toBe(2);
  });

  it("preserves same-commit editor registration when DashboardEditBridge mounts with the editor", async () => {
    const { result } = _renderBridge(`/acme/dashboards/edit/${DASH_A}`);
    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: DASH_A,
        editorData: _makePage({ title: "Direct Entry" }),
      });
    });

    expect(result.current.state.activeDashboardId).toBe(DASH_A);
    expect(result.current.state.editorData?.root.props?.title).toBe(
      "Direct Entry",
    );

    const route = result.current.bridge.getRoute();
    let renamePromise!: Promise<string>;
    act(() => {
      renamePromise = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "direct-rename",
        edit: { kind: "rename", title: "Renamed Direct" },
        isCurrent: () => {
          return true;
        },
      });
    });
    expect(await renamePromise).toBe("applied");
    expect(result.current.state.editorData?.root.props?.title).toBe("Renamed Direct");
  });

  it("cancels a buffered edit on abort before mount so it never applies or dirties the draft", async () => {
    const { result } = _renderBridge(`/acme/dashboards/edit/${DASH_A}`);
    const route = result.current.bridge.getRoute();
    const controller = new AbortController();

    let buffered: Promise<string> | undefined;
    act(() => {
      buffered = result.current.bridge.submit({
        dashboardId: DASH_A,
        epoch: route.epoch,
        pendingId: "aborted-edit",
        edit: { kind: "rename", title: "Should Never Apply" },
        isCurrent: () => {
          return true;
        },
        signal: controller.signal,
      });
    });

    act(() => {
      controller.abort();
    });
    await expect(buffered).resolves.toBe("stale");

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: DASH_A,
        editorData: _makePage({ title: "Clean Original" }),
      });
    });

    expect(result.current.state.editorData?.root.props?.title).toBe(
      "Clean Original",
    );
    expect(result.current.state.hasUnsavedChanges).toBe(false);
  });
});
