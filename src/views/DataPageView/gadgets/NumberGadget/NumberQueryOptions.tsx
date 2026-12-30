import { useLingui } from "@lingui/react/macro";
import { AdvancedSql } from "../GadgetSetup/AdvancedSql";
import { AskInWords } from "../GadgetSetup/AskInWords";
import type { NumberGadgetSettings as Settings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { ReactNode } from "react";

type NumberQueryOptionsProps = Readonly<{
  blockId?: string;
  baseQueryKey: string;
  query: Settings["query"];
  writeQuery: (query: Settings["query"]) => void;
}>;

/** Offers question and SQL entry in NumberGadgetSettings. */
export function NumberQueryOptions(props: NumberQueryOptionsProps): ReactNode {
  const { blockId, baseQueryKey, query, writeQuery } = props;
  const { t } = useLingui();
  return (
    <>
      <AskInWords
        errorMessage={t`We couldn't turn this into a number. Try other words, or choose data instead.`}
        key={baseQueryKey}
        question={query.question}
        onChange={writeQuery}
      />
      <AdvancedSql
        key={blockId}
        baseQueryKey={baseQueryKey}
        sql={query.sql}
        onChange={writeQuery}
      />
    </>
  );
}
