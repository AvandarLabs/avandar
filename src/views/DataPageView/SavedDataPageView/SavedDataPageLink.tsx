import { Anchor } from "@mantine/core";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { RegisteredRouter, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

type Props = {
  workspaceSlug: string;
  router: RegisteredRouter;
  navigate: ReturnType<typeof useNavigate>;
  dataPageId: DataPage.Id;
  label: string;
  startInTitle?: true;
};

/** Links a copy notification to the saved original or its new copy. */
export function SavedDataPageLink(props: Readonly<Props>): ReactNode {
  const { workspaceSlug, router, navigate, dataPageId, label, startInTitle } =
    props;
  const destination = {
    to: "/$workspaceSlug/dashboards/edit/$dataPageId" as const,
    params: { workspaceSlug, dataPageId },
    state: { startInTitle },
  };
  return (
    <Anchor
      size="sm"
      href={router.buildLocation(destination).href}
      onClick={(event) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        event.preventDefault();
        void navigate(destination);
      }}
    >
      {label}
    </Anchor>
  );
}
