import { Paper } from "@avandar/ui";
import { DataPageProblem } from "../page/DataPageProblem/DataPageProblem";
import type { ReactNode } from "react";

type Props =
  | { children: ReactNode; refetch?: never }
  | { children?: never; refetch: () => Promise<unknown> };

/** Frames the draft problem notices shown by DraftReaderView. */
export function DraftReaderProblemPanel({
  children,
  refetch,
}: Readonly<Props>): ReactNode {
  return (
    <Paper maw={720} mx="auto" p={0}>
      {refetch ? (
        <DataPageProblem
          onRetry={() => {
            void refetch();
          }}
        />
      ) : (
        children
      )}
    </Paper>
  );
}
