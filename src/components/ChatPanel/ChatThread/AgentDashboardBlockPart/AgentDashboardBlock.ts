import { z } from "zod";
import { DashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields";
import { parseChatTitle } from "$/agent/dashboardBlocks/dashboardEditFieldHelpers";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { Placement } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";

const CandidateSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  chartCount: z.number().int().nonnegative().optional(),
  updatedAt: z.string().optional(),
});

const PlacementSchema: z.ZodType<Placement> = z.union([
  z
    .object({
      edge: z.enum(["top", "bottom"]),
      fallback: z.boolean(),
    })
    .strict(),
  z
    .object({
      side: z.enum(["before", "after"]),
      anchorId: z.string().min(1),
      ordinal: z.number().int().positive(),
    })
    .strict(),
]);

const V1Schema = z.object({
  version: z.literal(1),
  cardId: z.string().trim().min(1).max(128),
  block: z.unknown(),
  candidates: z.array(CandidateSchema).min(1),
});

const V2RenameProposalSchema = z
  .object({
    kind: z.literal("rename"),
    title: z.string(),
  })
  .strict();

const V2InsertProposalSchema = z
  .object({
    kind: z.literal("insert"),
    block: z.unknown(),
    placement: PlacementSchema,
    anchorDashboardId: z.string().min(1).optional(),
  })
  .strict();

const V2Schema = z.object({
  version: z.literal(2),
  cardId: z.string().trim().min(1).max(128),
  proposal: z.union([V2RenameProposalSchema, V2InsertProposalSchema]),
  candidates: z.array(CandidateSchema).min(1),
});

/** Normalized proposal carried by an agent dashboard confirmation card. */
export type AgentDashboardEditProposal =
  | { readonly kind: "rename"; readonly title: string }
  | {
      readonly kind: "insert";
      readonly block: ChatGeneratedDashboardBlock;
      readonly placement: Placement;
      readonly anchorDashboardId?: string;
    };

/**
 * A dashboard edit (rename or block insert) the agent proposed for a
 * dashboard outside the active editor, stored in the chat thread.
 */
export type AgentDashboardBlockData = {
  readonly version: 1 | 2;
  readonly cardId: string;
  readonly proposal: AgentDashboardEditProposal;
  /** Present for insert proposals (and v1 cards) for legacy callers. */
  readonly block?: ChatGeneratedDashboardBlock;
  readonly candidates: readonly AgentDashboardCandidate[];
};

const PART_NAME = "agent-dashboard-block";

function _parseV1(value: unknown): AgentDashboardBlockData | undefined {
  const parsed = V1Schema.safeParse(value);
  if (!parsed.success) {
    return undefined;
  }
  const block = DashboardBlockFields.parseDashboardBlockFields(
    parsed.data.block,
  );
  if (block.kind !== "valid") {
    return undefined;
  }
  return {
    version: 1,
    cardId: parsed.data.cardId,
    block: block.block,
    proposal: {
      kind: "insert",
      block: block.block,
      placement: { edge: "bottom", fallback: false },
    },
    candidates: parsed.data.candidates,
  };
}

function _isValidInsertAnchor({
  proposal,
  candidates,
}: {
  proposal: z.infer<typeof V2InsertProposalSchema>;
  candidates: Array<z.infer<typeof CandidateSchema>>;
}): boolean {
  return (
    !("side" in proposal.placement) ||
    (candidates.length === 1 &&
      candidates[0]?.id === proposal.anchorDashboardId)
  );
}

function _parseV2(value: unknown): AgentDashboardBlockData | undefined {
  const parsed = V2Schema.safeParse(value);
  if (!parsed.success) {
    return undefined;
  }
  const { cardId, proposal, candidates } = parsed.data;
  if (proposal.kind === "rename") {
    const title = parseChatTitle(proposal.title);
    return title
      ? {
          version: 2,
          cardId,
          proposal: { kind: "rename", title },
          candidates,
        }
      : undefined;
  }
  const blockResult = DashboardBlockFields.parseDashboardBlockFields(
    proposal.block,
  );
  if (
    blockResult.kind !== "valid" ||
    blockResult.block.position !== undefined
  ) {
    return undefined;
  }
  if (!_isValidInsertAnchor({ proposal, candidates })) {
    return undefined;
  }
  return {
    version: 2,
    cardId,
    block: blockResult.block,
    proposal: {
      kind: "insert",
      block: blockResult.block,
      placement: proposal.placement,
      ...(proposal.anchorDashboardId
        ? { anchorDashboardId: proposal.anchorDashboardId }
        : {}),
    },
    candidates,
  };
}

/** Creates, stores, and reads the agent's dashboard cards in the chat. */
export const AgentDashboardBlock = {
  /** Part name exposed by `AgentDashboardBlock`. */
  PART_NAME,

  /** A new v1 insert card with its own id (bottom placement). */
  create: (
    options: Readonly<{
      block: ChatGeneratedDashboardBlock;
      candidates: readonly AgentDashboardCandidate[];
    }>,
  ): AgentDashboardBlockData => {
    return {
      version: 1,
      cardId: crypto.randomUUID(),
      block: options.block,
      proposal: {
        kind: "insert",
        block: options.block,
        placement: { edge: "bottom", fallback: false },
      },
      candidates: options.candidates,
    };
  },

  /** A new v2 edit card (rename or positioned insert) with its own id. */
  createEdit: (
    options: Readonly<{
      proposal: AgentDashboardEditProposal;
      candidates: readonly AgentDashboardCandidate[];
    }>,
  ): AgentDashboardBlockData => {
    return {
      version: 2,
      cardId: crypto.randomUUID(),
      proposal: options.proposal,
      ...(options.proposal.kind === "insert"
        ? { block: options.proposal.block }
        : {}),
      candidates: options.candidates,
    };
  },

  /** The message part that carries a card in an assistant reply. */
  toDataPart: (
    card: AgentDashboardBlockData,
  ): { type: "data"; name: string; data: AgentDashboardBlockData } => {
    return { type: "data", name: PART_NAME, data: card };
  },

  /** Reads stored v1 or v2 card data, or undefined when invalid. */
  parse: (value: unknown): AgentDashboardBlockData | undefined => {
    return _parseV2(value) ?? _parseV1(value);
  },
};
