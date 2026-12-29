/**
 * Map color palette using Avandar Theme colors
 * References colors from the Theme configuration for consistency
 */
import { ThemeColors } from "@/config/Theme";

// Semantic color tokens - map-specific usage with Theme colors
/** Shared map semantic colors configuration. */
export const mapSemanticColors = {
  // Water - vibrant blues using primary colors
  /** Theme value for water. */
  water: ThemeColors.blue[7],
  /** Theme value for waterway. */
  waterway: ThemeColors.blue[2],
  /** Theme value for ocean. */
  ocean: ThemeColors.blue[8],

  // Land - neutral colors for backgrounds
  /** Theme value for background. */
  background: ThemeColors.neutral[1],
  /** Theme value for landcover. */
  landcover: ThemeColors.neutral[3],
  /** Theme value for landuse. */
  landuse: ThemeColors.neutral[1],

  // Roads
  /** Theme value for road motorway. */
  roadMotorway: ThemeColors.neutral[3],
  /** Theme value for road trunk. */
  roadTrunk: ThemeColors.neutral[3],
  /** Theme value for road primary. */
  roadPrimary: ThemeColors.neutral[3],
  /** Theme value for road secondary. */
  roadSecondary: ThemeColors.neutral[2],
  /** Theme value for road tertiary. */
  roadTertiary: ThemeColors.neutral[3],
  /** Theme value for road residential. */
  roadResidential: ThemeColors.neutral[3],
  /** Theme value for road service. */
  roadService: ThemeColors.neutral[3],
  /** Theme value for road path. */
  roadPath: ThemeColors.neutral[2],

  // Natural features - vibrant greens using success colors
  /** Theme value for park. */
  park: ThemeColors.teal[8],
  /** Theme value for grass. */
  grass: ThemeColors.teal[8],
  /** Theme value for forest. */
  forest: ThemeColors.teal[9],
  /** Theme value for wood. */
  wood: ThemeColors.teal[9],

  // Urban features - modern grays using neutral colors
  /** Theme value for building. */
  building: ThemeColors.neutral[1],
  /** Theme value for building outline. */
  buildingOutline: ThemeColors.neutral[3],
  /** Theme value for building extrusion. */
  buildingExtrusion: ThemeColors.neutral[3],

  // Administrative - subtle but visible using neutral colors
  /** Theme value for admin boundary. */
  adminBoundary: ThemeColors.neutral[5],
  /** Theme value for admin fill. */
  adminFill: ThemeColors.neutral[2],
};
