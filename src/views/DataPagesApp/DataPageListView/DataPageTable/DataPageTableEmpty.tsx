import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { DataPageListSearch } from "../DataPageListSearch/DataPageListSearch";
import type { ReactNode } from "react";

type Props = { onSearch: (change: Partial<DataPageListSearch>) => void };

/** Lets the user reset a type filter that matches no pages. */
export function DataPageTableEmpty({ onSearch }: Readonly<Props>): ReactNode {
  return (
    <div>
      <p>
        <Trans>No pages of this type</Trans>
      </p>
      <Button
        variant="subtle"
        onClick={() => {
          return onSearch({ type: undefined });
        }}
      >
        <Trans>Show all pages</Trans>
      </Button>
    </div>
  );
}
