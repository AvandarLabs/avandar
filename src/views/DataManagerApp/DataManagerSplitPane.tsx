import { Flex } from "@mantine/core";
import { Outlet, useMatchRoute } from "@tanstack/react-router";
import css from "@/views/DataManagerApp/DataManagerApp.module.css";
import { DatasetNavbar } from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbar";
import type { DataManagerLists } from "@/views/DataManagerApp/useDataManagerLists/useDataManagerLists";
import type { ReactNode } from "react";

type Props = {
  lists: DataManagerLists;
  isListShown: boolean;
};

/**
 * Side-by-side list and detail panes inside `DataManagerApp`. Tracks which
 * pane is active on narrow viewports so mobile users see the list on the app
 * home and the routed page everywhere else.
 */
export function DataManagerSplitPane({
  lists,
  isListShown,
}: Readonly<Props>): ReactNode {
  const matchRoute = useMatchRoute();
  const isOnHome = Boolean(matchRoute({ to: "/$workspaceSlug/data-manager" }));
  const hasListItems =
    lists.datasets.length +
      lists.dictionaries.length +
      lists.crosswalks.length >
    0;
  const phonePane =
    isOnHome && (lists.isLoading || hasListItems) ? "list" : "detail";

  return (
    <Flex
      align="stretch"
      h="100%"
      mih={0}
      className={css.dataManagerApp}
      data-phone-pane={phonePane}
    >
      {isListShown ? (
        <DatasetNavbar
          className={css.dataManagerAppList}
          isLoading={lists.isLoading}
          datasets={lists.datasets}
          dictionaries={lists.dictionaries}
          crosswalks={lists.crosswalks}
        />
      ) : null}
      <Flex
        direction="column"
        flex={1}
        miw={0}
        mih={0}
        className={css.dataManagerAppDetail}
      >
        <Outlet />
      </Flex>
    </Flex>
  );
}
