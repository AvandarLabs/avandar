import { StoryboardTimeline } from "./StoryboardTimeline";

export { assetPathSchema } from "./primitives";
export { shotSchema } from "./shotSchema";
export { shotStructureSchema } from "./shotSchema/shotSchema";
export type {
  Shot,
  Storyboard,
  StoryboardCaptionOptions,
  StoryboardValidationOptions,
} from "./storyboardSchema/storyboardSchema";
export {
  makeStoryboardSchemaFromOptions,
  parseStoryboard,
  safeParseStoryboard,
  storyboardSchema,
  storyboardStructureSchema,
} from "./storyboardSchema/storyboardSchema";
export { StoryboardTimeline };
/** Documented timing API available to authored film compositions. */
export const absoluteCues = StoryboardTimeline.absoluteCues;
/** Documented timing API available to authored film compositions. */
export const declaredCutFrames = StoryboardTimeline.declaredCutFrames;
/** Documented timing API available to authored film compositions. */
export const durationInFrames = StoryboardTimeline.durationInFrames;
/** Documented timing API available to authored film compositions. */
export const timeline = StoryboardTimeline.timeline;
