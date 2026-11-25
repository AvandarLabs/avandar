import { propEq } from "@avandar/utils";
import {
  PLUGIN_UNIT_HALF_STROKE,
  type PluginInstallFramePose,
  type PluginInstallThemeMetrics,
} from "../PluginCapabilityInstallTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PluginCapabilityInstall.schema";

type PluginInstallObstacleOptions = {
  input: Input;
  timeline: readonly PluginInstallFramePose[];
  metrics: Readonly<PluginInstallThemeMetrics>;
  isSlotVisible: (pose: Readonly<PluginInstallFramePose>) => boolean;
  includeRecordCards: boolean;
  includeCountingStencil: boolean;
  includeSocketAndUtility: boolean;
  excludeRecordIndex?: number;
};

type CategoryRowBoxesOptions = {
  input: Readonly<Input>;
  category: Input["categories"][number];
  categoryIndex: number;
  pose: Readonly<PluginInstallFramePose>;
  defaultHalf: number;
};

const SOCKET_OUTER_BOX: StockObstacleBox = {
  xMin: 500 - PLUGIN_UNIT_HALF_STROKE,
  xMax: 895 + PLUGIN_UNIT_HALF_STROKE,
  yMin: 192 - PLUGIN_UNIT_HALF_STROKE,
  yMax: 302 + PLUGIN_UNIT_HALF_STROKE,
};

function _getRecordCardBoxes(
  input: Readonly<Input>,
  excludeRecordIndex: number | undefined,
): StockObstacleBox[] {
  return input.records.flatMap((_record, index) => {
    if (index === excludeRecordIndex) {
      return [];
    }
    const rowY = 153 + index * 48;
    return [
      {
        xMin: 45 - PLUGIN_UNIT_HALF_STROKE,
        xMax: 465 + PLUGIN_UNIT_HALF_STROKE,
        yMin: rowY - PLUGIN_UNIT_HALF_STROKE,
        yMax: rowY + 47 + PLUGIN_UNIT_HALF_STROKE,
      },
    ];
  });
}

function _getCategoryRowBoxes(
  options: Readonly<CategoryRowBoxesOptions>,
): StockObstacleBox[] {
  const { input, category, categoryIndex, pose, defaultHalf } = options;
  const rowY = 432 + categoryIndex * 46;
  const categoryRecords = input.records.filter(
    propEq("categoryId", category.id),
  );
  const rulerBox: StockObstacleBox = {
    xMin: 760,
    xMax: 895,
    yMin: rowY + 12 - PLUGIN_UNIT_HALF_STROKE,
    yMax: rowY + 12 + PLUGIN_UNIT_HALF_STROKE,
  };
  const barWidth = categoryRecords.length * 16.875 * pose.barProgress;
  const barBoxes: StockObstacleBox[] =
    barWidth > 0
      ? [{ xMin: 760, xMax: 760 + barWidth, yMin: rowY - 9, yMax: rowY + 8 }]
      : [];
  const markBoxes: StockObstacleBox[] = categoryRecords.flatMap(
    (record, markIndex) => {
      const sourceIndex = input.records.findIndex(propEq("id", record.id));
      if (!pose.tallyMarkVisible[sourceIndex]) {
        return [];
      }
      const markX = 768 + markIndex * 16.875;
      return [
        {
          xMin: markX - defaultHalf,
          xMax: markX + defaultHalf,
          yMin: rowY - 7,
          yMax: rowY + 7,
        },
      ];
    },
  );
  return [rulerBox, ...barBoxes, ...markBoxes];
}

function _getTallyBoxesForPose(
  input: Readonly<Input>,
  pose: Readonly<PluginInstallFramePose>,
  defaultHalf: number,
): StockObstacleBox[] {
  if (!pose.talliesVisible) {
    return [];
  }
  return input.categories.flatMap((category, categoryIndex) => {
    return _getCategoryRowBoxes({
      input,
      category,
      categoryIndex,
      pose,
      defaultHalf,
    });
  });
}

function _getPoseBoxes(
  options: Readonly<PluginInstallObstacleOptions>,
  pose: Readonly<PluginInstallFramePose>,
): StockObstacleBox[] {
  const { input, metrics, includeCountingStencil, includeSocketAndUtility } =
    options;
  const stencilBoxes: StockObstacleBox[] =
    includeCountingStencil && pose.stencilVisible
      ? [
          {
            xMin: 244 - PLUGIN_UNIT_HALF_STROKE,
            xMax: 469 + PLUGIN_UNIT_HALF_STROKE,
            yMin: 148 - PLUGIN_UNIT_HALF_STROKE,
            yMax: 148 + input.records.length * 48 + 7 + PLUGIN_UNIT_HALF_STROKE,
          },
        ]
      : [];
  const utilityBoxes: StockObstacleBox[] =
    includeSocketAndUtility && pose.utilityVisible
      ? [
          {
            xMin: 508 - PLUGIN_UNIT_HALF_STROKE,
            xMax: 887 + PLUGIN_UNIT_HALF_STROKE,
            yMin: pose.utilityY - PLUGIN_UNIT_HALF_STROKE,
            yMax: pose.utilityY + 100 + PLUGIN_UNIT_HALF_STROKE,
          },
        ]
      : [];
  return [
    ...stencilBoxes,
    ...utilityBoxes,
    ..._getTallyBoxesForPose(input, pose, metrics.defaultHalf),
  ];
}

/**
 * Collects every coexisting stroked record card, counting stencil, socket,
 * moving utility body, ruler, bar, and tally mark box across `timeline`.
 */
export function getPluginInstallObstacleBoxes(
  options: Readonly<PluginInstallObstacleOptions>,
): StockObstacleBox[] {
  const {
    input,
    timeline,
    isSlotVisible,
    includeRecordCards,
    includeSocketAndUtility,
    excludeRecordIndex,
  } = options;
  const visiblePoses = timeline.filter(isSlotVisible);
  if (visiblePoses.length === 0) {
    return [];
  }
  const staticCards = includeRecordCards
    ? _getRecordCardBoxes(input, excludeRecordIndex)
    : [];
  const staticSocket = includeSocketAndUtility ? [SOCKET_OUTER_BOX] : [];
  return [
    ...staticCards,
    ...staticSocket,
    ...visiblePoses.flatMap((pose) => {
      return _getPoseBoxes(options, pose);
    }),
  ];
}
