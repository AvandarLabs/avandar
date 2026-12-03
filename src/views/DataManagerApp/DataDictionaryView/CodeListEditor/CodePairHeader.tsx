import { Text } from "@mantine/core";
import { ValueSideHeading } from "@/components/dataDictionaries/ValueSideHint/ValueSideHeading";
import css from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodeListEditor.module.css";
import type { ReactNode } from "react";

type Props = {
  hasHandle: boolean;
};

/**
 * The column headings above the rows in `CodePairList`. They share the rows'
 * grid, so each heading sits over its input, and each side's info icon
 * defines it.
 */
export function CodePairHeader({ hasHandle }: Readonly<Props>): ReactNode {
  return (
    <Text
      component="div"
      size="xs"
      fw={600}
      c="dimmed"
      className={css.codeListEditorHeader}
      data-has-handle={hasHandle}
    >
      {hasHandle ? <span /> : null}
      <ValueSideHeading side="source" />
      <span />
      <ValueSideHeading side="target" />
    </Text>
  );
}
