import { useSqlDisplayCatalog } from "@/components/sql/sql-helpers/useSqlDisplayCatalog";
import { AvaSqlBlockInner } from "./AvaSqlBlockInner";
import type { AvaSqlBlockProps } from "./AvaSqlBlock";
import type { ReactNode } from "react";

/** Renders `AvaSqlBlockInner` with the catalog from `useSqlDisplayCatalog`. */
export function AvaSqlBlockWithHookCatalog(props: AvaSqlBlockProps): ReactNode {
  const { catalog } = useSqlDisplayCatalog();
  return <AvaSqlBlockInner {...props} catalog={catalog} />;
}
