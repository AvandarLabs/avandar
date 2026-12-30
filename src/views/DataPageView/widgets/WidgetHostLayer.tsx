import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { WidgetHostContent } from "@/views/DataPageView/widgets/WidgetHostContent";
import type { ReactNode } from "react";

/**
 * Draws every gadget into the element the registry keeps for it. Each is keyed
 * by its block's id, so React never remounts one because its block moved.
 * Render it once, next to the page's editor.
 */
export function WidgetHostLayer(): ReactNode {
  const { widgetHosts } = useDataPageEditorSession();
  const hosts = useSyncExternalStore(
    widgetHosts.subscribe,
    widgetHosts.getSnapshot,
  );
  return hosts.map(({ element, block }) => {
    return createPortal(<WidgetHostContent block={block} />, element, block.id);
  });
}
