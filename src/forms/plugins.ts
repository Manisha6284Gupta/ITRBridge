import type { SectionPlugin } from '../sections/_contract';
import { businessBooks } from '../sections/businessBooks';
import { businessPresumptive } from '../sections/businessPresumptive';
import { capGains } from '../sections/capGains';
import { deductions } from '../sections/deductions';
import { houseProperty } from '../sections/houseProperty';
import { identity } from '../sections/identity';
import { lossoffset } from '../sections/lossoffset';
import { otherSources } from '../sections/otherSources';
import { salary } from '../sections/salary';
import { taxes } from '../sections/taxes';
import { tdsTcs } from '../sections/tdsTcs';

/** The one canonical composition; `src/forms/*.manifest.ts` list the per-form subsets by id. */
export const ALL_PLUGINS: SectionPlugin[] = [
  identity,
  salary,
  houseProperty,
  otherSources,
  capGains,
  deductions,
  tdsTcs,
  taxes,
  lossoffset,
  businessPresumptive,
  businessBooks,
];
