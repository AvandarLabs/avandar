import type {
  PipelineConfig,
  PipelineDriveConfig,
} from "@etl/EtlConfig/PipelineConfig.types";
import type { EtlOrganizationLabels } from "@etl/EtlEngine/EtlEngine.types";

/**
 * One drive's organization labels: its own when it sets any, otherwise the
 * pipeline's. A drive's labels replace the pipeline's whole, so a drive
 * never shows a label for a level it does not fill. Pipelines call this for
 * each drive when building the labels they record in the drives table.
 *
 * @param options.config - The pipeline config.
 * @param options.drive - One of its drives.
 * @returns The labels, possibly empty.
 */
export function getOrganizationLabelsFromDrive(options: {
  config: PipelineConfig;
  drive: PipelineDriveConfig;
}): EtlOrganizationLabels {
  return (
    options.drive.organizationLabels ?? options.config.organizationLabels ?? {}
  );
}
