import { useLingui } from "@lingui/react/macro";
import { VisuallyHidden } from "@mantine/core";
import css from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/ApplyPreviewDrawer.module.css";
import type { PreviewCellStatus } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/previewColumns";
import type { PreviewCell } from "@/views/DataManagerApp/ApplyDictionariesView/usePreviewRows";
import type { ReactNode } from "react";

type Props = {
  cell: PreviewCell;
  status: PreviewCellStatus;
};

/** Displays one preview cell's raw, converted, or unmatched value. */
export function PreviewCellValue(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { cell, status } = props;
  if (status === "changed") {
    return (
      <>
        <del className={css.previewOld}>{cell.raw}</del>{" "}
        <ins className={css.previewNew}>
          {cell.converted === "" ? (
            <span className={css.previewEmpty}>{t`empty`}</span>
          ) : (
            cell.converted
          )}
        </ins>
      </>
    );
  }
  if (status === "unmatched") {
    return (
      <>
        {cell.raw}
        <VisuallyHidden>{t`, not in the list`}</VisuallyHidden>
      </>
    );
  }
  return cell.raw;
}
