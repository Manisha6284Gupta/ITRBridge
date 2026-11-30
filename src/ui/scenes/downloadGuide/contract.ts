import type { PipelineResult } from '../../../core/orchestrator';
import { guideFor, type Guide } from '../docGuides/contract';
import type { Regime } from '../../session/vm';

export interface DownloadGuideProps {
  /** Back to Fix these; the runner owns the route. */
  onBack?: () => void;
  /** Back to Start after the data is deleted; the runner owns the route. */
  onDeleted: () => void;
}

export interface DownloadPayload {
  fileName: string;
  json: object;
  /** A data URL, so the file never touches a server and needs no Blob plumbing. */
  href: string;
  sizeBytes: number;
}

/** `${form}-AY2026-27.json` — the form name already carries its ITR prefix exactly once. */
export function buildDownload(result: PipelineResult, regime: Regime): DownloadPayload {
  const side = result.forms[regime];
  const fileName = `${side.form}-AY2026-27.json`;
  const text = JSON.stringify(side.json, null, 2);
  return {
    fileName,
    json: side.json,
    href: `data:application/json;charset=utf-8,${encodeURIComponent(text)}`,
    sizeBytes: new TextEncoder().encode(text).byteLength,
  };
}

export function utilityGuide(): Guide {
  return guideFor('utility');
}
