import { VIDEO_FONT_REGISTRY } from "./videoTheme/videoFontRegistry/VideoFonts";

/** Avandar's brand typeface name, for code that names the face directly. */
export const FACE = "Figtree";

/**
 * Shared composition typography. Product scenes retain their own source font.
 */
export const TYPE = VIDEO_FONT_REGISTRY.figtree.stack;

/** Monospace stack for commands, code and terminal text drawn by scenes. */
export const MONO = VIDEO_FONT_REGISTRY.systemMono.stack;
