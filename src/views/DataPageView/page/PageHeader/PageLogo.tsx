import { HeaderPicture } from "@/views/DataPageView/pictures/HeaderPicture/HeaderPicture";
import type { ReactNode } from "react";

/** The logo above the page title. */
export function PageLogo(): ReactNode {
  return <HeaderPicture part="logo" mode="slot" />;
}
