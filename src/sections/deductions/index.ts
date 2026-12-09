// Task 15: deductions plugin. Writes the aggregate Chapter VI-A block for
// the engine-supported keys, both regime sides. Itemized 80* schedules and
// unsupported sections are D32/D33: loud leftovers, never fabricated rows.
import { CAP_80EE, CAP_80EEA, CAP_80EEB, CAP_80G_CASH, DEDUCTION_TIERS } from '../../modules/engine/constants';
import { eligible80G, normalizeDeductions } from '../../core/deductions';
import { PipelineError } from '../../core/pipelineError';
import { toRupees } from '../../modules/money/money';
import type { DeductionsFrag } from '../../modules/types';
import type { FormKey, PluginContext, SectionPlugin } from '../_contract';
import { rules } from './rules';

type AnyRec = Record<string, any>;

/**
 * An old-regime 80C/80D claim whose required detail rows are missing or do not tie out.
 * A PipelineError so the compile refuses into the manual-review scene with this reason,
 * instead of writing a return the utility would reject.
 */
export class DeductionsError extends PipelineError {
  constructor(message: string) {
    super('manual_review_needed', [message]);
    this.name = 'DeductionsError';
  }
}

const inr = (paise: number): string => `₹${toRupees(paise).toLocaleString('en-IN')}`;

/**
 * The loud block for 80C/80D only: the raw user claim, the schedule total and the row sums must
 * tie in paise (the capped allowed amount is a separate field and never part of the tie), and
 * each 80D tier premium must be the sum of its insurer rows. Every other section keeps its
 * existing leftover behaviour.
 *
 * Every failed check is collected and thrown once, joined by newlines, so the manual-review
 * screen can list all of them (UI-16). One failure keeps its exact old message.
 */
const checkDetailBlock = (
  details: DeductionsFrag | undefined,
  claims: ReturnType<typeof normalizeDeductions>['claims'],
): void => {
  const reasons: string[] = [];
  if (claims.Section80C > 0) {
    const claim = claims.Section80C;
    const rows = details?.section80C ?? [];
    if (rows.length === 0) {
      reasons.push(
        `Section 80C is claimed (${inr(claim)}), but the Schedule 80C investment rows are missing - add the receipts or policy documents so the rows can be read, or correct the claim.`,
      );
    } else if (rows.some((row) => !row.identificationNo)) {
      reasons.push(
        `Section 80C is claimed (${inr(claim)}), but a Schedule 80C row has no readable identification number - add the receipt that shows the policy or document number, or correct the claim.`,
      );
    } else {
      const total = rows.reduce((sum, row) => sum + row.amount, 0);
      if (total !== claim) {
        reasons.push(
          `Section 80C is claimed (${inr(claim)}), but the Schedule 80C rows total ${inr(total)} - the claim, the schedule total and the row sums must be equal. Add or correct the receipts, or correct the claim.`,
        );
      }
    }
  }

  if (claims.Section80D > 0) {
    const claim = claims.Section80D;
    const d = details?.section80D;
    if (!d) {
      reasons.push(
        `Section 80D is claimed (${inr(claim)}), but the Schedule 80D tier details are missing - add the insurer certificate so the premium split can be read, or correct the claim.`,
      );
    } else {
      const tiers = [
        { tier: 'selfFamily' as const, label: 'self and family', senior: d.seniorSelfFamily === 'Y', premium: d.selfFamilyPremium },
        { tier: 'parents' as const, label: 'parents', senior: d.parentsSenior === 'Y', premium: d.parentsPremium },
      ];
      for (const t of tiers) {
        const rows = (d.insurers ?? []).filter((row) => row.tier === t.tier);
        if (t.premium === undefined || t.premium <= 0) {
          if (rows.length > 0) {
            reasons.push(
              `Section 80D is claimed (${inr(claim)}), but insurer rows for ${t.label} have no premium entered to tie to - correct the claim or the certificate.`,
            );
          }
          continue;
        }
        if (rows.length === 0 || rows.some((row) => !row.insurerName || !row.policyNo)) {
          reasons.push(
            `Section 80D is claimed (${inr(claim)}), but the insurer name and policy number are missing for ${t.label} - add the insurer certificate so the rows can be read, or correct the claim.`,
          );
          continue;
        }
        if (rows.some((row) => row.senior !== t.senior)) {
          reasons.push(
            `Section 80D is claimed (${inr(claim)}), but an insurer row for ${t.label} sits on the wrong senior-citizen line - correct the certificate details or the claim.`,
          );
          continue;
        }
        const total = rows.reduce((sum, row) => sum + row.amount, 0);
        if (total !== t.premium) {
          reasons.push(
            `Section 80D is claimed (${inr(claim)}), but the insurer rows for ${t.label} total ${inr(total)} while the premium entered is ${inr(t.premium)} - add or correct the insurer certificate, or correct the claim.`,
          );
        }
      }
    }
  }
  if (reasons.length > 0) throw new DeductionsError(reasons.join('\n'));
};

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';

const writeFields = (
  target: AnyRec,
  fields: ReturnType<typeof normalizeDeductions>['claims'],
  includeGga: boolean,
): void => {
  target.Section80C = toRupees(fields.Section80C);
  target.Section80CCD1B = toRupees(fields.Section80CCD1B);
  target.Section80CCDEmployeeOrSE = toRupees(fields.Section80CCDEmployeeOrSE);
  target.Section80CCDEmployer = toRupees(fields.Section80CCDEmployer);
  target.Section80D = toRupees(fields.Section80D);
  target.Section80DD = toRupees(fields.Section80DD);
  target.Section80DDB = toRupees(fields.Section80DDB);
  target.Section80E = toRupees(fields.Section80E);
  target.Section80EE = toRupees(fields.Section80EE);
  target.Section80EEA = toRupees(fields.Section80EEA);
  target.Section80EEB = toRupees(fields.Section80EEB);
  target.Section80G = toRupees(fields.Section80G);
  if (includeGga) target.Section80GGA = toRupees(fields.Section80GGA);
  target.Section80GGC = toRupees(fields.Section80GGC);
  target.Section80U = toRupees(fields.Section80U);
  target.Section80TTA = toRupees(fields.Section80TTA);
  target.Section80TTB = toRupees(fields.Section80TTB);
  target.TotalChapVIADeductions = toRupees(
    fields.TotalChapVIADeductions - (includeGga ? 0 : fields.Section80GGA),
  );
};

const writeDetails = (
  formObject: AnyRec,
  form: FormKey,
  details: DeductionsFrag | undefined,
  claims: ReturnType<typeof normalizeDeductions>['claims'],
  leftovers: string[],
): void => {
  if (!details) return;

  if (details.section80C) {
    const rows: AnyRec[] = [];
    let total = 0;
    details.section80C.forEach((row, index) => {
      if (!row.identificationNo) {
        leftovers.push(`80C item ${index + 1}: identification number missing - row not written.`);
        return;
      }
      rows.push({ IdentificationNo: row.identificationNo, Amount: toRupees(row.amount) });
      total += row.amount;
    });
    const schedule = formObject.Schedule80C;
    schedule.Schedule80CDtls = rows;
    schedule.TotalAmt = toRupees(total);
    if (total > claims.Section80C) {
      leftovers.push(`80C detail (${total} paise) exceeds the aggregate claim (${claims.Section80C} paise) - confirm.`);
    }
  }

  if (details.section80D) {
    const d = details.section80D;
    const target = formObject.Schedule80D.Sec80DSelfFamSrCtznHealth;
    target.SeniorCitizenFlag = d.seniorSelfFamily;
    target.ParentsSeniorCitizenFlag = d.parentsSenior;
    // The core owns the tier cap; the supplied eligible amount is only a cross-check.
    target.EligibleAmountOfDedn = toRupees(claims.Section80D);
    const selfSenior = d.seniorSelfFamily === 'Y';
    const parentsSenior = d.parentsSenior === 'Y';
    if (d.selfFamilyPremium !== undefined) {
      target[selfSenior ? 'HlthInsPremSlfFamSrCtzn' : 'HealthInsPremSlfFam'] = toRupees(d.selfFamilyPremium);
    }
    if (d.selfFamilyEligible !== undefined) {
      target[selfSenior ? 'SelfAndFamilySeniorCitizen' : 'SelfAndFamily'] = toRupees(d.selfFamilyEligible);
    }
    if (d.selfFamilyPreventive !== undefined) {
      target[selfSenior ? 'PrevHlthChckUpSlfFamSrCtzn' : 'PrevHlthChckUpSlfFam'] = toRupees(d.selfFamilyPreventive);
    }
    if (d.parentsPremium !== undefined) {
      target[parentsSenior ? 'HlthInsPremParentsSrCtzn' : 'HlthInsPremParents'] = toRupees(d.parentsPremium);
    }
    if (d.parentsEligible !== undefined) {
      target[parentsSenior ? 'ParentsSeniorCitizen' : 'Parents'] = toRupees(d.parentsEligible);
    }
    if (d.parentsPreventive !== undefined) {
      target[parentsSenior ? 'PrevHlthChckUpParentsSrCtzn' : 'PrevHlthChckUpParents'] = toRupees(d.parentsPreventive);
    }
    if (d.eligibleAmount !== claims.Section80D) {
      leftovers.push(
        `80D detail eligible amount (${d.eligibleAmount} paise) differs from the aggregate claim (${claims.Section80D} paise) - confirm.`,
      );
    }
    // Insurer rows go into the one HIDtls object for their tier and senior line; the block above
    // has already refused any tier whose rows are missing or do not tie to the premium.
    const writeInsurers = (tier: 'selfFamily' | 'parents', senior: boolean, key: string): void => {
      const rows = (d.insurers ?? []).filter((row) => row.tier === tier && row.senior === senior);
      if (rows.length === 0) return;
      target[key].Sch80DInsDtls = rows.map((row) => ({
        InsurerName: row.insurerName,
        PolicyNo: row.policyNo,
        HealthInsAmt: toRupees(row.amount),
      }));
      target[key].TotalPayments = toRupees(rows.reduce((sum, row) => sum + row.amount, 0));
    };
    writeInsurers('selfFamily', selfSenior, selfSenior ? 'Sec80DSelfFamSrCtznHIDtls' : 'Sec80DSelfFamHIDtls');
    writeInsurers('parents', parentsSenior, parentsSenior ? 'Sec80DParentsSrCtznHIDtls' : 'Sec80DParentsHIDtls');
  }

  if (details.section80E) {
    const rows: AnyRec[] = [];
    let total = 0;
    details.section80E.forEach((row, index) => {
      if (!row.lenderName || !row.accountNo || !row.date) {
        leftovers.push(`80E loan ${index + 1}: lender/account/date missing - row not written.`);
        return;
      }
      rows.push({
        LoanTknFrom: row.lenderType,
        BankOrInstnName: row.lenderName,
        LoanAccNoOfBankOrInstnRefNo: row.accountNo,
        DateofLoan: row.date,
        TotalLoanAmt: toRupees(row.totalLoan),
        LoanOutstndngAmt: toRupees(row.outstanding),
        Interest80E: toRupees(row.interest),
      });
      total += row.interest;
    });
    formObject.Schedule80E.Schedule80EDtls = rows;
    formObject.Schedule80E.TotalInterest80E = toRupees(total);
    if (total !== claims.Section80E) {
      leftovers.push(`80E detail interest (${total} paise) differs from the aggregate claim (${claims.Section80E} paise) - confirm.`);
    }
  } else if (claims.Section80E > 0) {
    leftovers.push('80E is claimed but the loan detail is missing - the 80E schedule is not written.');
  }

  if (details.section80G) {
    const groups: Record<string, { cash: number; other: number; eligible: number; rows: AnyRec[] }> = {
      '100': { cash: 0, other: 0, eligible: 0, rows: [] },
      '50_no_appr': { cash: 0, other: 0, eligible: 0, rows: [] },
      '100_appr': { cash: 0, other: 0, eligible: 0, rows: [] },
      '50_appr': { cash: 0, other: 0, eligible: 0, rows: [] },
    };
    const derived80G = eligible80G(details.section80G);
    details.section80G.forEach((row, index) => {
      if (!row.doneeName || !row.doneePan || !row.address) {
        leftovers.push(`80G donee ${index + 1}: name/PAN/address missing - row not written.`);
        return;
      }
      // s.80G: one shared derivation with the tax math (cash cap per donee PAN, then 100/50).
      const eligible = derived80G.rows[index]?.eligible ?? 0;
      if (row.eligible !== undefined && row.eligible !== eligible) {
        leftovers.push(
          `80G donee ${index + 1}: supplied eligible ${row.eligible} paise differs from the derived ${eligible} paise (100%/50% of the eligible donation after the ₹2,000 cash cap) - the derived amount is written.`,
        );
      }
      if (row.address.pinCode === undefined) {
        leftovers.push(`80G donee ${index + 1}: PIN code missing - row not written.`);
        return;
      }
      const group = groups[row.category];
      const address: AnyRec = {
        AddrDetail: row.address.addrDetail,
        CityOrTownOrDistrict: row.address.cityOrTownOrDistrict,
        StateCode: row.address.stateCode,
        PinCode: row.address.pinCode,
      };
      if (row.address.pinCode !== undefined) address.PinCode = row.address.pinCode;
      const detail: AnyRec = {
        DoneeWithPanName: row.doneeName,
        DoneePAN: row.doneePan,
        AddressDetail: address,
        DonationAmtCash: toRupees(row.donationCash),
        DonationAmtOtherMode: toRupees(row.donationOther),
        DonationAmt: toRupees(row.donationCash + row.donationOther),
        EligibleDonationAmt: toRupees(eligible),
      };
      if (row.arn) detail.ArnNbr = row.arn;
      group.rows.push(detail);
      group.cash += row.donationCash;
      group.other += row.donationOther;
      group.eligible += eligible;
    });
    const schedule = formObject.Schedule80G;
    const writeGroup = (key: string, node: AnyRec, cashKey: string, otherKey: string, totalKey: string, eligibleKey: string): void => {
      const group = groups[key];
      if (group.rows.length === 0) return;
      node.DoneeWithPan = group.rows;
      node[cashKey] = toRupees(group.cash);
      node[otherKey] = toRupees(group.other);
      node[totalKey] = toRupees(group.cash + group.other);
      node[eligibleKey] = toRupees(group.eligible);
    };
    writeGroup('100', schedule.Don100Percent, 'TotDon100PercentCash', 'TotDon100PercentOtherMode', 'TotDon100Percent', 'TotEligibleDon100Percent');
    writeGroup('50_no_appr', schedule.Don50PercentNoApprReqd, 'TotDon50PercentNoApprReqdCash', 'TotDon50PercentNoApprReqdOtherMode', 'TotDon50PercentNoApprReqd', 'TotEligibleDon50Percent');
    writeGroup('100_appr', schedule.Don100PercentApprReqd, 'TotDon100PercentApprReqdCash', 'TotDon100PercentApprReqdOtherMode', 'TotDon100PercentApprReqd', 'TotEligibleDon100PercentApprReqd');
    writeGroup('50_appr', schedule.Don50PercentApprReqd, 'TotDon50PercentApprReqdCash', 'TotDon50PercentApprReqdOtherMode', 'TotDon50PercentApprReqd', 'TotEligibleDon50PercentApprReqd');
    const cash = Object.values(groups).reduce((sum, group) => sum + group.cash, 0);
    const other = Object.values(groups).reduce((sum, group) => sum + group.other, 0);
    const eligible = Object.values(groups).reduce((sum, group) => sum + group.eligible, 0);
    schedule.TotalDonationsUs80GCash = toRupees(cash);
    schedule.TotalDonationsUs80GOtherMode = toRupees(other);
    schedule.TotalDonationsUs80G = toRupees(cash + other);
    schedule.TotalEligibleDonationsUs80G = toRupees(eligible);
    const cashByPan = new Map<string, number>();
    for (const row of details.section80G) {
      cashByPan.set(row.doneePan, (cashByPan.get(row.doneePan) ?? 0) + row.donationCash);
    }
    for (const [pan, cashPaise] of cashByPan) {
      if (cashPaise > CAP_80G_CASH) {
        leftovers.push(
          `80G donee ${pan}: cash donations of ₹${toRupees(cashPaise)} exceed the ₹2,000 cap - the excess is not eligible; reduce the claim.`,
        );
      }
    }
    if (eligible !== claims.Section80G) {
      leftovers.push(`80G eligible detail (${eligible} paise) differs from the aggregate claim (${claims.Section80G} paise) - confirm.`);
    }
  } else if (claims.Section80G > 0) {
    leftovers.push('80G is claimed but the donee detail is missing - the 80G schedule is not written.');
  }

  if (details.section80DD) {
    const dd = details.section80DD;
    const amount = dd.nature === '2' ? DEDUCTION_TIERS['80dd'].severe : DEDUCTION_TIERS['80dd'].normal;
    const schedule = formObject.Schedule80DD;
    schedule.NatureOfDisability = dd.nature;
    schedule.TypeOfDisability = dd.type;
    schedule.DependentType = dd.dependentType;
    schedule.DeductionAmount = toRupees(amount);
    if (dd.dependentPan) schedule.DependentPan = dd.dependentPan;
    if (dd.dependentAadhaar) schedule.DependentAadhaar = dd.dependentAadhaar;
    if (dd.form10IaAck) schedule.Form10IAAckNum = dd.form10IaAck;
    if (dd.udid) schedule.UDIDNum = dd.udid;
    if (amount !== claims.Section80DD) {
      leftovers.push(`80DD detail derives ${amount} paise but the aggregate claim is ${claims.Section80DD} paise - confirm.`);
    }
  } else if (claims.Section80DD > 0) {
    leftovers.push('80DD is claimed but the disability detail is missing - the 80DD schedule is not written.');
  }

  if (details.section80U) {
    const u = details.section80U;
    const amount = u.nature === '2' ? DEDUCTION_TIERS['80u'].severe : DEDUCTION_TIERS['80u'].normal;
    const schedule = formObject.Schedule80U;
    schedule.NatureOfDisability = u.nature;
    schedule.TypeOfDisability = u.type;
    schedule.DeductionAmount = toRupees(amount);
    if (u.form10IaAck) schedule.Form10IAAckNum = u.form10IaAck;
    if (u.udid) schedule.UDIDNum = u.udid;
    if (amount !== claims.Section80U) {
      leftovers.push(`80U detail derives ${amount} paise but the aggregate claim is ${claims.Section80U} paise - confirm.`);
    }
  } else if (claims.Section80U > 0) {
    leftovers.push('80U is claimed but the disability detail is missing - the 80U schedule is not written.');
  }

  if (details.section80DDB) {
    const ddb = details.section80DDB;
    const cap = ddb.usrType === '2' ? DEDUCTION_TIERS['80ddb'].senior : DEDUCTION_TIERS['80ddb'].normal;
    const block = form === 'ITR-1' || form === 'ITR-2' || form === 'ITR-3'
      ? (form === 'ITR-1' ? formObject.ITR1_IncomeDeductions : formObject.ScheduleVIA)
      : formObject.IncomeDeductions;
    const usr = block.UsrDeductUndChapVIA;
    usr.Section80DDBUsrType = ddb.usrType;
    usr.NameOfSpecDisease80DDB = ddb.disease;
    usr.Section80DDB = toRupees(ddb.amount);
    block.DeductUndChapVIA.Section80DDB = toRupees(Math.min(ddb.amount, cap));
    if (Math.min(ddb.amount, cap) !== claims.Section80DDB) {
      leftovers.push(`80DDB detail (${ddb.amount} paise, capped ${cap}) differs from the aggregate claim (${claims.Section80DDB} paise) - confirm.`);
    }
  } else if (claims.Section80DDB > 0) {
    leftovers.push('80DDB is claimed but the patient/disease detail is missing - flags not written.');
  }

  const loanRows = (
    rows: Array<{
      lenderType: 'B' | 'I';
      lenderName: string;
      accountNo: string;
      date: string;
      totalLoan: number;
      outstanding: number;
      interest: number;
    }>,
    interestKey: string,
    extra?: (row: { vehicleRegNo?: string }) => AnyRec | null,
  ): { rows: AnyRec[]; total: number } => {
    const out: AnyRec[] = [];
    let total = 0;
    rows.forEach((row, index) => {
      if (!row.lenderName || !row.accountNo || !row.date) {
        leftovers.push(`Loan ${index + 1}: lender/account/date missing - row not written.`);
        return;
      }
      const mapped: AnyRec = {
        LoanTknFrom: row.lenderType,
        BankOrInstnName: row.lenderName,
        LoanAccNoOfBankOrInstnRefNo: row.accountNo,
        DateofLoan: row.date,
        TotalLoanAmt: toRupees(row.totalLoan),
        LoanOutstndngAmt: toRupees(row.outstanding),
        [interestKey]: toRupees(row.interest),
      };
      const extraFields = extra?.(row as { vehicleRegNo?: string });
      if (extraFields === null) return;
      if (extraFields) Object.assign(mapped, extraFields);
      out.push(mapped);
      total += row.interest;
    });
    return { rows: out, total };
  };

  if (details.section80EE) {
    const { rows, total } = loanRows(details.section80EE, 'Interest80EE');
    formObject.Schedule80EE.Schedule80EEDtls = rows;
    formObject.Schedule80EE.TotalInterest80EE = toRupees(total);
    if (total > CAP_80EE) {
      leftovers.push(`80EE detail interest (${total} paise) exceeds the ₹50,000 cap - the allowed claim is capped.`);
    }
    if (Math.min(total, CAP_80EE) !== claims.Section80EE) {
      leftovers.push(`80EE detail interest (${total} paise) differs from the capped aggregate claim (${claims.Section80EE} paise) - confirm.`);
    }
  } else if (claims.Section80EE > 0) {
    leftovers.push('80EE is claimed but the loan detail is missing - the 80EE schedule is not written.');
  }

  if (details.section80EEA) {
    const { rows, total } = loanRows(details.section80EEA.loans, 'Interest80EEA');
    formObject.Schedule80EEA.PropStmpDtyVal = toRupees(details.section80EEA.propertyStampDutyValue);
    formObject.Schedule80EEA.Schedule80EEADtls = rows;
    formObject.Schedule80EEA.TotalInterest80EEA = toRupees(total);
    if (total > CAP_80EEA) {
      leftovers.push(`80EEA detail interest (${total} paise) exceeds the ₹1,50,000 cap - the allowed claim is capped.`);
    }
    if (Math.min(total, CAP_80EEA) !== claims.Section80EEA) {
      leftovers.push(`80EEA detail interest (${total} paise) differs from the capped aggregate claim (${claims.Section80EEA} paise) - confirm.`);
    }
  } else if (claims.Section80EEA > 0) {
    leftovers.push('80EEA is claimed but the loan/stamp-duty detail is missing - the 80EEA schedule is not written.');
  }

  if (details.section80EEB) {
    const { rows, total } = loanRows(details.section80EEB, 'Interest80EEB', (row) => {
      if (!row.vehicleRegNo) {
        leftovers.push('80EEB loan: vehicle registration number missing - row not written.');
        return null;
      }
      return { VehicleRegNo: row.vehicleRegNo };
    });
    formObject.Schedule80EEB.Schedule80EEBDtls = rows;
    formObject.Schedule80EEB.TotalInterest80EEB = toRupees(total);
    if (total > CAP_80EEB) {
      leftovers.push(`80EEB detail interest (${total} paise) exceeds the ₹1,50,000 cap - the allowed claim is capped.`);
    }
    if (Math.min(total, CAP_80EEB) !== claims.Section80EEB) {
      leftovers.push(`80EEB detail interest (${total} paise) differs from the capped aggregate claim (${claims.Section80EEB} paise) - confirm.`);
    }
  } else if (claims.Section80EEB > 0) {
    leftovers.push('80EEB is claimed but the EV-loan detail is missing - the 80EEB schedule is not written.');
  }

  if (details.section80GGC) {
    const rows: AnyRec[] = [];
    let cash = 0;
    let other = 0;
    let eligibleTotal = 0;
    details.section80GGC.forEach((row, index) => {
      if (!row.donationDate) {
        leftovers.push(`80GGC donation ${index + 1}: date missing - row not written.`);
        return;
      }
      if (!row.partyName || !row.partyPan) {
        leftovers.push(`80GGC donation ${index + 1}: the political party name and PAN are required - row not written.`);
        return;
      }
      if (row.donationCash > 0) {
        leftovers.push(`80GGC donation ${index + 1}: cash is not eligible - excluded from the eligible amount.`);
      }
      const eligible = Math.min(row.eligible, row.donationOther);
      if (eligible < row.eligible) {
        leftovers.push(`80GGC donation ${index + 1}: eligible amount capped to the non-cash donation.`);
      }
      const mapped: AnyRec = {
        DonationDate: row.donationDate,
        DonationAmtCash: toRupees(row.donationCash),
        DonationAmtOtherMode: toRupees(row.donationOther),
        DonationAmt: toRupees(row.donationCash + row.donationOther),
        EligibleDonationAmt: toRupees(eligible),
      };
      if (row.partyName) mapped.PoliticalPartyName = row.partyName;
      if (row.partyPan) mapped.PoliticalPartyPAN = row.partyPan;
      if (row.refNo) mapped.TransactionRefNum = row.refNo;
      if (row.ifsc) mapped.IFSCCode = row.ifsc;
      rows.push(mapped);
      cash += row.donationCash;
      other += row.donationOther;
      eligibleTotal += eligible;
    });
    const schedule = formObject.Schedule80GGC;
    schedule.Schedule80GGCDetails = rows;
    schedule.TotalDonationAmtCash80GGC = toRupees(cash);
    schedule.TotalDonationAmtOtherMode80GGC = toRupees(other);
    schedule.TotalDonationsUs80GGC = toRupees(cash + other);
    schedule.TotalEligibleDonationAmt80GGC = toRupees(eligibleTotal);
    if (eligibleTotal !== claims.Section80GGC) {
      leftovers.push(`80GGC eligible detail (${eligibleTotal} paise) differs from the aggregate claim (${claims.Section80GGC} paise) - confirm.`);
    }
  } else if (claims.Section80GGC > 0) {
    leftovers.push('80GGC is claimed but the donation detail is missing - the 80GGC schedule is not written.');
  }

  if (form !== 'ITR-4') {
    if (details.section80GGA) {
      const rows: AnyRec[] = [];
      let cash = 0;
      let other = 0;
      let eligibleTotal = 0;
      details.section80GGA.forEach((row, index) => {
        if (!row.doneeName || !row.doneePan || !row.address) {
          leftovers.push(`80GGA donation ${index + 1}: donee name/PAN/address missing - row not written.`);
          return;
        }
        if (row.address.pinCode === undefined) {
          leftovers.push(`80GGA donation ${index + 1}: PIN code missing - row not written.`);
          return;
        }
        if (row.donationCash > 0) {
          leftovers.push(`80GGA donation ${index + 1}: cash is excluded from the eligible amount (D34).`);
        }
        const eligible = Math.min(row.eligible, row.donationOther);
        if (eligible < row.eligible) {
          leftovers.push(`80GGA donation ${index + 1}: eligible amount capped to the non-cash donation.`);
        }
        const address: AnyRec = {
          AddrDetail: row.address.addrDetail,
          CityOrTownOrDistrict: row.address.cityOrTownOrDistrict,
          StateCode: row.address.stateCode,
          PinCode: row.address.pinCode,
        };
        const mapped: AnyRec = {
          RelevantClauseUndrDedClaimed: row.relevantClause,
          NameOfDonee: row.doneeName,
          AddressDetail: address,
          DoneePAN: row.doneePan,
          DonationAmtCash: toRupees(row.donationCash),
          DonationAmtOtherMode: toRupees(row.donationOther),
          DonationAmt: toRupees(row.donationCash + row.donationOther),
          EligibleDonationAmt: toRupees(eligible),
        };
        rows.push(mapped);
        cash += row.donationCash;
        other += row.donationOther;
        eligibleTotal += eligible;
      });
      const schedule = formObject.Schedule80GGA;
      schedule.DonationDtlsSciRsrchRuralDev = rows;
      schedule.TotalDonationAmtCash80GGA = toRupees(cash);
      schedule.TotalDonationAmtOtherMode80GGA = toRupees(other);
      schedule.TotalDonationsUs80GGA = toRupees(cash + other);
      schedule.TotalEligibleDonationAmt80GGA = toRupees(eligibleTotal);
      if (eligibleTotal !== claims.Section80GGA) {
        leftovers.push(`80GGA eligible detail (${eligibleTotal} paise) differs from the aggregate claim (${claims.Section80GGA} paise) - confirm.`);
      }
    } else if (claims.Section80GGA > 0) {
      leftovers.push('80GGA is claimed but the donation detail is missing - the 80GGA schedule is not written.');
    }
  }
};

export const deductions: SectionPlugin = {
  id: 'deductions',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': [
      'ITR1_IncomeDeductions.UsrDeductUndChapVIA',
      'ITR1_IncomeDeductions.DeductUndChapVIA',
      'Schedule80C',
      'Schedule80D',
      'Schedule80DD',
      'Schedule80U',
      'Schedule80E',
      'Schedule80EE',
      'Schedule80EEA',
      'Schedule80EEB',
      'Schedule80G',
      'Schedule80GGA',
      'Schedule80GGC',
    ],
    'ITR-4': [
      'IncomeDeductions.UsrDeductUndChapVIA',
      'IncomeDeductions.DeductUndChapVIA',
      'Schedule80C',
      'Schedule80D',
      'Schedule80DD',
      'Schedule80U',
      'Schedule80E',
      'Schedule80EE',
      'Schedule80EEA',
      'Schedule80EEB',
      'Schedule80G',
      'Schedule80GGC',
    ],
    'ITR-2': [
      'ScheduleVIA', 'Schedule80C', 'Schedule80D', 'Schedule80DD', 'Schedule80U', 'Schedule80E',
      'Schedule80EE', 'Schedule80EEA', 'Schedule80EEB', 'Schedule80G', 'Schedule80GGA', 'Schedule80GGC',
    ],
    'ITR-3': [
      'ScheduleVIA', 'Schedule80C', 'Schedule80D', 'Schedule80DD', 'Schedule80U', 'Schedule80E',
      'Schedule80EE', 'Schedule80EEA', 'Schedule80EEB', 'Schedule80G', 'Schedule80GGA', 'Schedule80GGC',
    ],
  },
  map(form, income, into, ctx: PluginContext) {
    const leftovers: string[] = [];
    const computed = normalizeDeductions(income, ctx.regime, ctx.age, ctx.engine?.ccd1Allowed);
    leftovers.push(...computed.warnings);

    const hasOldClaims = computed.claims.Section80C > 0
      || computed.claims.Section80CCD1B > 0
      || computed.claims.Section80CCDEmployeeOrSE > 0
      || computed.claims.Section80CCDEmployer > 0
      || computed.claims.Section80D > 0
      || computed.claims.Section80DD > 0
      || computed.claims.Section80DDB > 0
      || computed.claims.Section80E > 0
      || computed.claims.Section80EE > 0
      || computed.claims.Section80EEA > 0
      || computed.claims.Section80EEB > 0
      || computed.claims.Section80G > 0
      || computed.claims.Section80GGA > 0
      || computed.claims.Section80GGC > 0
      || computed.claims.Section80U > 0;
    const details = (income.fragments as { deductions?: DeductionsFrag }).deductions;
    if (hasOldClaims && !details) {
      leftovers.push(
        'Deduction detail schedules are not populated - aggregate claims only; confirm itemized details.',
      );
    }

    const formObject = into as AnyRec;
    const includeGga = form !== 'ITR-4';
    if (!includeGga && computed.claims.Section80GGA > 0) {
      leftovers.push('80GGA is not available on ITR-4 - "other than cash" claim excluded; remove it.');
    }
    if (itr2Family(form)) {
      const via = formObject.ScheduleVIA;
      writeFields(via.UsrDeductUndChapVIA, computed.claims, includeGga);
      writeFields(via.DeductUndChapVIA, computed.allowed, includeGga);
    } else {
      const block = form === 'ITR-1' ? formObject.ITR1_IncomeDeductions : formObject.IncomeDeductions;
      writeFields(block.UsrDeductUndChapVIA, computed.claims, includeGga);
      writeFields(block.DeductUndChapVIA, computed.allowed, includeGga);
    }
    if (form === 'ITR-3') {
      const via = formObject.ScheduleVIA;
      for (const [target, fields] of [
        [via.UsrDeductUndChapVIA, computed.claims],
        [via.DeductUndChapVIA, computed.allowed],
      ] as const) {
        const partB = fields.Section80C
          + fields.Section80CCD1B
          + fields.Section80CCDEmployeeOrSE
          + fields.Section80CCDEmployer
          + fields.Section80D
          + fields.Section80DD
          + fields.Section80DDB
          + fields.Section80E
          + fields.Section80EE
          + fields.Section80EEA
          + fields.Section80EEB
          + fields.Section80G
          + fields.Section80GGA
          + fields.Section80GGC;
        const partD = fields.Section80TTA + fields.Section80TTB + fields.Section80U;
        target.TotPartBchapterVIA = toRupees(partB);
        target.TotPartCchapterVIA = 0;
        target.TotPartCAandDchapterVIA = toRupees(partD);
      }
    }
    if (ctx.regime === 'old') {
      checkDetailBlock(details, computed.claims);
      writeDetails(formObject, form, details, computed.claims, leftovers);
    }

    return {
      sectionTotals: {
        head: 'deductions',
        grossThisSection: computed.allowed.TotalChapVIADeductions - (includeGga ? 0 : computed.allowed.Section80GGA),
      },
      leftovers,
    };
  },
  rules,
};
