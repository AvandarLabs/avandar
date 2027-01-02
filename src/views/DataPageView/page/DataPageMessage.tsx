import { useLingui } from "@lingui/react/macro";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import type { ReactNode } from "react";

/** Says why a page is not shown, in place of the page. */
export function DataPageMessage({
  children,
}: {
  children: ReactNode;
}): ReactNode {
  const { t } = useLingui();
  return (
    <AppSlate title={t`Page`} containerProps={{ bg: "white" }}>
      {children}
    </AppSlate>
  );
}
