import { createContext } from "react";
import type { DataPagePictureSource } from "@/clients/dataPages/pictures/DataPagePictureSource";

/** Supplies picture files to page display components. */
export const DataPagePictureSourceContext = createContext<
  DataPagePictureSource | undefined
>(undefined);
