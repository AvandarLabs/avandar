import { HeaderPicture } from "@/views/DataPageView/pictures/HeaderPicture/HeaderPicture";
import css from "./AddHeaderPictures.module.css";
import type { ReactNode } from "react";

/** Renders the cover and logo, including their add actions. */
export function AddHeaderPictures(): ReactNode {
  return (
    <div className={css.addHeaderPictures}>
      <HeaderPicture part="cover" mode="add" />
      <HeaderPicture part="logo" mode="add" />
    </div>
  );
}
