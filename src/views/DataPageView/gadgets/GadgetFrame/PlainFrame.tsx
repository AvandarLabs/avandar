import { useLingui } from "@lingui/react/macro";
import css from "./GadgetFrame.module.css";
import { GadgetTitleLine } from "./GadgetTitleLine";
import { ResettableGadgetBoundary } from "./ResettableGadgetBoundary";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

/** Draws a gadget that has a plain body. */
export function PlainFrame({
  block,
  mode,
  onChange,
  view,
  Body,
}: Readonly<
  GadgetFrameProps & {
    view: AnyGadgetView;
    Body: React.ComponentType<{ block: DataPageDocument.GadgetBlock }>;
  }
>): ReactNode {
  const { i18n } = useLingui();
  const automatic = i18n._(view.label);
  return (
    <section className={css.gadgetFrame} aria-label={block.name || automatic}>
      <GadgetTitleLine
        title={automatic}
        name={block.name}
        hidden={block.hideName}
        mode={mode}
        isNumber={false}
        onName={
          onChange &&
          ((name) => {
            return onChange({ name: name || undefined }, "name");
          })
        }
      />
      <div data-gadget-body="" className={css.gadgetFrameBody}>
        <ResettableGadgetBoundary
          kind={block.kind}
          mode={mode}
          retry={() => {}}
        >
          <Body block={block} />
        </ResettableGadgetBoundary>
      </div>
    </section>
  );
}
