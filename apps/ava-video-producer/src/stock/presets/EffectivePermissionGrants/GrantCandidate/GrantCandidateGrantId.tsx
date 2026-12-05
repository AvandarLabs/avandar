import { GrantGate } from "./GrantGate";
import { GrantRail } from "./GrantRail";
import { GrantToken } from "./GrantToken";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../EffectivePermissionGrants.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
};

type Props = {
  frame: Readonly<ParentProps>["frame"];
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  grant: Readonly<ParentProps>["input"]["grants"][number];
  index: number;
  isExcluded: boolean | Readonly<ParentProps>["input"]["restricted"] | boolean;
  closure: number;
  x: number;
  y: number;
  visibility: number;
};

/** Renders the grant candidate grant id in authored paint order. */
export function GrantCandidateGrantId(options: Readonly<Props>): ReactNode {
  return (
    <g
      data-grant-id={options.grant.id}
      data-grant-excluded={options.isExcluded}
    >
      <GrantRail x={options.x} />
      <g opacity={options.visibility}>
        <GrantToken
          grant={options.grant}
          index={options.index}
          x={options.x}
          y={options.y}
          closure={options.closure}
          color={
            options.isExcluded ? options.tokens.color.highlight : options.accent
          }
        />
      </g>
      {options.isExcluded ? (
        <GrantGate
          grantId={options.grant.id}
          x={options.x}
          y={options.y}
          closure={options.closure}
          frame={options.frame}
        />
      ) : undefined}
    </g>
  );
}
