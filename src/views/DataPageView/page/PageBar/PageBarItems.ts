import { PageSetupButton } from "@/views/DataPageView/page/PageSetup/PageSetupButton";
import { SaveStatus } from "@/views/DataPageView/page/PageBar/SaveStatus/SaveStatus";
import { UndoRedoButtons } from "@/views/DataPageView/page/PageBar/UndoRedoButtons";
import type { ComponentType } from "react";

type PageBarItem = { id: string; Component: ComponentType };

/** What the bar over an open page has on it, from its reading start. */
export const PageBarItems: readonly PageBarItem[] = [
  { id: "saveStatus", Component: SaveStatus },
  { id: "undoRedo", Component: UndoRedoButtons },
  { id: "pageSetup", Component: PageSetupButton },
];
