import { Box } from "@mantine/core";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { DataPageProblem } from "@/views/DataPageView/page/DataPageProblem/DataPageProblem";
import type { ReactNode } from "react";

/** A message about the whole page, under its bar. */
export function PageNotice(): ReactNode {
  const { isReadOnly } = useDataPageEditorSession();
  return isReadOnly ? (
    <Box p="md">
      <DataPageProblem reason="newer" />
    </Box>
  ) : null;
}
