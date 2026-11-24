import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./UtteranceToModelDraft.schema";

/** Stock preset identity for Utterance To Model Draft slots and neighbors. */
export const UTTERANCE_DRAFT_ITEM = "utterance-to-model-draft";
/** Authored fixed font size of the measured source sentence fragments. */
export const SENTENCE_FONT_SIZE = 12;
/** Left origin of the measured source sentence and headings. */
export const SENTENCE_X = 60;
/** Alphabetic baseline of the first source sentence line. */
export const SENTENCE_Y = 115;
/** Rightmost wrapping boundary of the source sentence. */
export const SENTENCE_MAX_X = 900;
/** Authored wrapping width of the source sentence (900 - 60). */
export const SENTENCE_WIDTH = SENTENCE_MAX_X - SENTENCE_X;
/** Fixed baseline step between wrapped source sentence lines. */
export const SENTENCE_LINE_STEP = 38;
/** Top coordinate of the opaque `SourceSentenceBacking` rectangle. */
export const SENTENCE_BACKING_TOP_Y = 96;
/** Padding below the lowest sentence baseline in `SourceSentenceBacking`. */
export const SENTENCE_BACKING_PADDING_BOTTOM = 14;
/** Vertical offset of mapped fragment underlines below the line baseline. */
export const SENTENCE_UNDERLINE_OFFSET_Y = 8;
/** Top edge of `draft-caption-backing` below the source sentence area. */
export const DRAFT_CAPTION_BACKING_TOP_Y = 208;
/** Alphabetic baseline of the `copy.draft` section caption. */
export const DRAFT_CAPTION_Y = 230;
/** Horizontal relation bar y in horizontal model layout. */
export const RELATION_TOP_BAR_Y = 265;
/** Outer top edge of the top entity socket in stacked model layout. */
export const STACKED_ENTITY_TOP_OUTER_Y = 274.5;
/** Width of each `PhraseSocket` card. */
export const SOCKET_WIDTH = 254;
/** Height of each `PhraseSocket` card. */
export const SOCKET_HEIGHT = 96;
/** Half of the default 1 px border stroke on `PhraseSocket` cards. */
export const SOCKET_HALF_STROKE = 0.5;
/** Horizontal text inset inside `PhraseSocket` cards. */
export const SOCKET_TEXT_X = 12;
/** Vertical baseline of the role heading inside `PhraseSocket` cards. */
export const SOCKET_ROLE_Y = 19;
/** Vertical baseline of the authored label inside `PhraseSocket` cards. */
export const SOCKET_LABEL_Y = 53;
/** Authored wrapping width of `PhraseSocket` and `PhraseCopy` text. */
export const SOCKET_TEXT_WIDTH = 230;
/** Left vertex x of the optional acceptance checkmark path. */
export const ACCEPTANCE_CHECK_LEFT_X = 875;
/** Top vertex y of the optional acceptance checkmark path. */
export const ACCEPTANCE_CHECK_TOP_Y = 548;

const PHRASE_COPY_FADE_FRAMES = 2;

/** Unsupported geometry diagnostic fields shared across draft text slots. */
export type UtteranceDraftDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Authored geometry and identity metadata for one draft slip item. */
export type UtteranceDraftItemDescriptor = {
  slotPrefix: string;
  x: number;
  y: number;
  role: string;
  label: string;
  partId: string;
  roleFieldPath: ReadonlyArray<string | number>;
  labelFieldPath: ReadonlyArray<string | number>;
};

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  neighbor: TextSlotIdentity;
  includeBox?: boolean;
  includeShape?: boolean;
  includeReveal?: boolean;
  includeTempo?: boolean;
};

/** Creates a canonical non-text neighbor identity for draft diagnostics. */
export function createUtteranceNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: UTTERANCE_DRAFT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns half of the scaled `stroke.default` width for guide clearance. */
export function getUtteranceDefaultStrokeHalf(
  theme: ResolvedVideoTheme,
): number {
  return (theme.semantic.stroke.default * theme.semantic.stroke.scale) / 2;
}

/** Returns half of the scaled `stroke.emphasis` width for checkmark bounds. */
export function getUtteranceEmphasisStrokeHalf(
  theme: ResolvedVideoTheme,
): number {
  return (theme.semantic.stroke.emphasis * theme.semantic.stroke.scale) / 2;
}

/** Returns the bottom clearance edge above draft sockets for `copy.draft`. */
export function getUtteranceDraftCaptionBottomY(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): number {
  return input.modelLayout === "stacked"
    ? STACKED_ENTITY_TOP_OUTER_Y
    : RELATION_TOP_BAR_Y - getUtteranceDefaultStrokeHalf(theme);
}

/** Returns the outer bottom edge of the lowest draft socket above review. */
export function getUtteranceBottomSocketOuterY(input: Readonly<Input>): number {
  if (input.draft.attributes.length > 0) {
    return 404 + SOCKET_HEIGHT + SOCKET_HALF_STROKE;
  }
  if (input.modelLayout === "stacked") {
    return 395 + SOCKET_HEIGHT + SOCKET_HALF_STROKE;
  }
  return 315 + SOCKET_HEIGHT + SOCKET_HALF_STROKE;
}

function _getEntityDescriptors(
  input: Readonly<Input>,
  isHorizontal: boolean,
): UtteranceDraftItemDescriptor[] {
  return input.draft.entities.map((entity, index) => {
    return {
      slotPrefix: `draft.entities.${index}`,
      x: isHorizontal ? 60 + index * 610 : 60,
      y: isHorizontal ? 285 : 275 + index * 120,
      role: input.copy.entity,
      label: entity.label,
      partId: entity.partId,
      roleFieldPath: ["copy", "entity"] as const,
      labelFieldPath: ["draft", "entities", index, "label"] as const,
    };
  });
}

function _getRelationAndAttributeDescriptors(
  input: Readonly<Input>,
  isHorizontal: boolean,
): UtteranceDraftItemDescriptor[] {
  const relations = input.draft.relationships.map((relation, index) => {
    return {
      slotPrefix: `draft.relationships.${index}`,
      x: isHorizontal ? 365 : 470,
      y: isHorizontal ? 315 : 300,
      role: input.copy.relationship,
      label: relation.label,
      partId: relation.partId,
      roleFieldPath: ["copy", "relationship"] as const,
      labelFieldPath: ["draft", "relationships", index, "label"] as const,
    };
  });
  const attributes = input.draft.attributes.map((attribute, index) => {
    const isFirstEntity = attribute.entityId === input.draft.entities[0].id;
    return {
      slotPrefix: `draft.attributes.${index}`,
      x: isHorizontal ? (isFirstEntity ? 60 : 670) : 690,
      y: 404,
      role: input.copy.attribute,
      label: attribute.label,
      partId: attribute.partId,
      roleFieldPath: ["copy", "attribute"] as const,
      labelFieldPath: ["draft", "attributes", index, "label"] as const,
    };
  });
  return [...relations, ...attributes];
}

/** Returns the ordered entity, relationship, and optional attribute slips. */
export function getUtteranceDraftItemDescriptors(
  input: Readonly<Input>,
): UtteranceDraftItemDescriptor[] {
  const isHorizontal = input.modelLayout === "horizontal";
  return [
    ..._getEntityDescriptors(input, isHorizontal),
    ..._getRelationAndAttributeDescriptors(input, isHorizontal),
  ];
}

/** Returns the 1 px stroke-inset interior rectangle of one `PhraseSocket`. */
export function getUtteranceSocketBounds(): StockTextRectangle {
  return {
    x: SOCKET_HALF_STROKE,
    y: SOCKET_HALF_STROKE,
    width: SOCKET_WIDTH - SOCKET_HALF_STROKE * 2,
    height: SOCKET_HEIGHT - SOCKET_HALF_STROKE * 2,
  };
}

/**
 * Returns a `scale-arrive` diagnostic when slow `motion.tempo` extends a
 * `PhraseCopy` fadeout past the next copy's start or socket reveal cue.
 */
export function getUtteranceTempoDiagnostic(
  theme: ResolvedVideoTheme,
  neighbors: readonly TextSlotIdentity[],
): UtteranceDraftDiagnostic | undefined {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  if (scales.scale(PHRASE_COPY_FADE_FRAMES) <= PHRASE_COPY_FADE_FRAMES) {
    return undefined;
  }
  return {
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField: "motion.tempo",
    unsupportedNeighbors: neighbors,
  };
}

/**
 * Resolves rough-box, rough-shape, reveal-easing, and tempo diagnostics for
 * one `UtteranceToModelDraft` slot producer.
 */
export function getUtteranceSlotDiagnostic({
  theme,
  neighbor,
  includeBox = false,
  includeShape = false,
  includeReveal = false,
  includeTempo = false,
}: Readonly<SlotDiagnosticOptions>): UtteranceDraftDiagnostic | undefined {
  if (includeBox && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [neighbor],
    };
  }
  if (includeShape && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [neighbor],
    };
  }
  const easingDiagnostic = includeReveal
    ? getUncertifiedMotionEasingFromTheme({
        theme,
        kinds: ["reveal"],
        neighbors: [neighbor],
      })
    : undefined;
  return (
    easingDiagnostic ??
    (includeTempo ? getUtteranceTempoDiagnostic(theme, [neighbor]) : undefined)
  );
}
