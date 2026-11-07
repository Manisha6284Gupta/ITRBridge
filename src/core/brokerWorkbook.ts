// One owner for reading a broker workbook, kept out of the pipeline module so the
// browser's file classifier can read a workbook without loading the PDF parser.
import type { WorkBook } from 'xlsx';
import { normalizeBroker } from '../modules/parsers/broker';
import { normalizeBrokerStatement } from '../modules/parsers/brokerStatement';
import type { StatementChargeRow } from '../modules/parsers/brokerStatement';
import { detectFormat } from '../modules/parsers/io/detect';
import { loadProfile } from '../modules/parsers/io/profiles';
import { tableFromWorkbook } from '../modules/parsers/io/readFile';
import type { BrokerRow } from '../modules/types';
import { PipelineError } from './pipelineError';

/**
 * Read one broker workbook into rows. Exported so the drop box can accept a workbook per broker:
 * each file is parsed on its own, and the rows are handed to the pipeline together.
 */
export function brokerReadFromWorkbook(workbook: WorkBook): {
  rows: BrokerRow[];
  charges: StatementChargeRow[];
} {
  const tables = tableFromWorkbook(workbook);
  const detected = detectFormat(tables.table);
  if (detected.bridge !== 'broker') {
    throw new PipelineError('manual_review_needed', [
      'broker workbook: the profile was not recognized - confirm the file format or enter the rows manually.',
    ]);
  }
  const profile = loadProfile(detected.profile_id);
  if (profile.shape !== 'broker_statement') {
    return { rows: normalizeBroker(tables.table, profile), charges: [] };
  }
  const all = normalizeBrokerStatement({ tables: tables.tables }, profile);
  return {
    rows: all.filter((row): row is BrokerRow => 'symbol' in row),
    charges: all.filter(
      (row): row is StatementChargeRow => 'kind' in row && row.kind === 'charge',
    ),
  };
}

/** Trades from one broker workbook. One owner for the read; `brokerReadFromWorkbook` adds the charges. */
export function brokerRowsFromWorkbook(workbook: WorkBook): BrokerRow[] {
  return brokerReadFromWorkbook(workbook).rows;
}
