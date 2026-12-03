import { OpenDataAcquisitionFailedError } from "$/connectors/open-data/openDataErrors.ts";
import {
  SocrataCountResponseSchema,
  SocrataViewMetadataSchema,
} from "$/connectors/open-data/SocrataClient/SocrataClient.schemas.ts";
import type { OpenDataHttp } from "$/connectors/open-data/CkanClient/CkanClient.types.ts";
import type {
  SocrataClient,
  SocrataViewMetadata,
} from "$/connectors/open-data/SocrataClient/SocrataClient.types.ts";

function _trimTrailingSlash(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

async function _getSocrataJson(args: {
  http: Readonly<OpenDataHttp>;
  url: string;
  socrataDatasetId: string;
}): Promise<unknown> {
  try {
    return await args.http.get(args.url);
  } catch (cause) {
    throw new OpenDataAcquisitionFailedError(
      { code: "socrata-unreachable", socrataDatasetId: args.socrataDatasetId },
      cause,
    );
  }
}

async function _getMetadata(
  http: Readonly<OpenDataHttp>,
  args: Readonly<{ baseUrl: string; socrataDatasetId: string }>,
): Promise<SocrataViewMetadata> {
  const root = _trimTrailingSlash(args.baseUrl);
  const url = `${root}/api/views/${args.socrataDatasetId}.json`;
  const body = await _getSocrataJson({
    http,
    url,
    socrataDatasetId: args.socrataDatasetId,
  });
  const wire = SocrataViewMetadataSchema.parse(body);
  return {
    id: wire.id,
    name: wire.name,
    rowsUpdatedAt: wire.rowsUpdatedAt,
    viewLastModified: wire.viewLastModified,
  };
}

async function _getRowCount(
  http: Readonly<OpenDataHttp>,
  args: Readonly<{ baseUrl: string; socrataDatasetId: string }>,
): Promise<number> {
  const root = _trimTrailingSlash(args.baseUrl);
  const url = `${root}/resource/${args.socrataDatasetId}.json?%24select=count(*)`;
  const body = await _getSocrataJson({
    http,
    url,
    socrataDatasetId: args.socrataDatasetId,
  });
  const [row] = SocrataCountResponseSchema.parse(body);
  return Number(row?.count ?? "0");
}

async function _getRows(
  http: Readonly<OpenDataHttp>,
  args: Readonly<{
    baseUrl: string;
    socrataDatasetId: string;
    maxRows: number;
  }>,
): Promise<string> {
  const root = _trimTrailingSlash(args.baseUrl);
  const url = `${root}/resource/${args.socrataDatasetId}.csv?%24limit=${args.maxRows}`;
  try {
    const bytes = await http.getBytes(url);
    return new TextDecoder().decode(bytes);
  } catch (cause) {
    throw new OpenDataAcquisitionFailedError(
      { code: "socrata-unreachable", socrataDatasetId: args.socrataDatasetId },
      cause,
    );
  }
}

/**
 * Reads Socrata view metadata and resource rows over an injected HTTP layer.
 *
 * Stateless, and every call takes its base URL as an argument, mirroring
 * `CkanClient` exactly: one client serves every Socrata-hosted portal, from
 * `data.cityofnewyork.us` to any other government deployment of the same
 * platform.
 */
export function createSocrataClient(
  http: Readonly<OpenDataHttp>,
): SocrataClient {
  return {
    getMetadata: (args) => {
      return _getMetadata(http, args);
    },
    getRowCount: (args) => {
      return _getRowCount(http, args);
    },
    getRows: (args) => {
      return _getRows(http, args);
    },
  };
}
