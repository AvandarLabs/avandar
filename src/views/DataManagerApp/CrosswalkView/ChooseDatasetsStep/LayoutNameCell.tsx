import { Trans } from "@lingui/react/macro";
import { Badge, Group } from "@mantine/core";
import { LayoutName } from "@/views/DataManagerApp/CrosswalkView/layoutLabel/LayoutName";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { ReactNode } from "react";

type Props = {
  layout: CrosswalkDraft.Layout;
  datasetsById: ReadonlyMap<string, CrosswalkLayout.Dataset>;
  nameId: string;
};

/** A layout's name cell: the name, and the Reference tag on the reference. */
export function LayoutNameCell(props: Readonly<Props>): ReactNode {
  return (
    <Group gap="xs" wrap="nowrap">
      <LayoutName
        layout={props.layout}
        datasetsById={props.datasetsById}
        nameId={props.nameId}
      />
      {props.layout.isReference ? (
        <Badge size="sm" variant="light" color="primary" tt="none">
          <Trans>Reference</Trans>
        </Badge>
      ) : null}
    </Group>
  );
}
