import { SaveStatus } from "@/views/DataPageView/page/PageBar/SaveStatus/SaveStatus";
import { UndoRedoButtons } from "@/views/DataPageView/page/PageBar/UndoRedoButtons";
import { PageSetupButton } from "@/views/DataPageView/page/PageSetup/PageSetupButton";
import { PageViewSwitch } from "@/views/DataPageView/page/PageView/PageViewSwitch";
import type { ComponentType } from "react";

type PageBarItem = { id: string; Component: ComponentType };

/** What the bar over an open page has on it, from its reading start. */
export const PageBarItems: readonly PageBarItem[] = [
  { id: "saveStatus", Component: SaveStatus },
  { id: "undoRedo", Component: UndoRedoButtons },
  { id: "view", Component: PageViewSwitch },
  { id: "pageSetup", Component: PageSetupButton },
];
