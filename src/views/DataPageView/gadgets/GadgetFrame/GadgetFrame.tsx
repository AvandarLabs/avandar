import { Text } from "@mantine/core";
import css from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame.module.css";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = { block: DataPageDocument.GadgetBlock };

/** A gadget with its title over it. It fills the height its block has. */
export function GadgetFrame({ block }: Props): ReactNode {
  const { kind, name, hideName } = block;
  const drawing = GadgetViews.get(kind)?.drawing;
  const Body = drawing?.type === "plain" ? drawing.Body : undefined;
  return (
    <div className={css.gadgetFrame}>
      {name && !hideName ? (
        <Text size="sm" fw={500} className={css.gadgetFrameTitle}>
          {name}
        </Text>
      ) : null}
      <div className={css.gadgetFrameBody}>
        {Body ? <Body block={block} /> : null}
      </div>
    </div>
  );
}
