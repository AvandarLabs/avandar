import { HeaderPicture } from "@/views/DataPageView/pictures/HeaderPicture/HeaderPicture";
import type { ReactNode } from "react";

/** The picture controls and cover above a page title. */
export function PageCover(): ReactNode {
  return <HeaderPicture part="cover" mode="slot" />;
}
