import { Text } from "@mantine/core";
import css from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame.module.css";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = { block: DataPageDocument.GadgetBlock };

/** A gadget with its title over it. It fills the height its block has. */
export function GadgetFrame({ block }: Props): ReactNode {
  const { kind, name, hideName } = block;
  const Body = GadgetViews.get(kind)?.Body;
  return (
    <div className={css.frame}>
      {name && !hideName ? (
        <Text size="sm" fw={500} className={css.title}>
          {name}
        </Text>
      ) : null}
      <div className={css.body}>{Body ? <Body block={block} /> : null}</div>
    </div>
  );
}
