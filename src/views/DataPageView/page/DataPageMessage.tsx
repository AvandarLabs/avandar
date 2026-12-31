import { useLingui } from "@lingui/react/macro";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { DataPageProblem } from "@/views/DataPageView/page/DataPageProblem/DataPageProblem";
import type { ComponentProps, ReactNode } from "react";

/** Says why a page is not shown, in place of the page. */
export function DataPageMessage(
  props: ComponentProps<typeof DataPageProblem>,
): ReactNode {
  const { t } = useLingui();
  return (
    <AppSlate title={t`Page`} containerProps={{ bg: "white", p: "xl" }}>
      <DataPageProblem {...props} />
    </AppSlate>
  );
}
