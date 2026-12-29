import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getEffectiveStockTextStyle } from "../graphics-common/getEffectiveStockTextStyle";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicTextRole } from "../graphics-common/graphicCommon.types";

const CHART_ROLES = [
  "eyebrow",
  "pill",
  "footnote",
  "lineNumber",
  "code",
  "field",
  "meta",
  "title",
  "body",
  "figure",
  "choice",
  "data",
  "detail",
  "note",
  "secondary",
] as const;

/** Curated fixtures declare the admitted line height for every actual role. */
export function getChartSource(
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  const graphic = Object.fromEntries(
    CHART_ROLES.map((role) => {
      return [role, { family: "$atomic.fontFamily.selected", lineHeight }];
    }),
  );
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "chart-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "chart-test",
          label: "Chart test",
          extends: "classic",
          other: {
            video: {
              atomic: { fontFamily: { selected: font } },
              semantic: { text: { graphic } },
            },
          },
        },
      ],
    },
    overrideIds: [],
  });
}

/** Creates a chart text slot fixture with the selected theme typography. */
export function createChartTextSlotFixture({
  theme,
  roleName,
  size,
  ...slot
}: Readonly<{
  theme: ResolvedVideoTheme;
  roleName: GraphicTextRole;
  size?: string;
}> &
  Omit<
    SingleLineTextSlot,
    "role" | "fontSize" | "policy" | "tokenPath"
  >): SingleLineTextSlot {
  return {
    ...slot,
    policy: "single-line",
    tokenPath: `text.graphic.${roleName}`,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[roleName],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
      size,
    }),
  };
}
