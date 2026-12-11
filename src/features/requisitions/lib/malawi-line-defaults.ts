import type {
  RequisitionLineItem,
  RequisitionTemplate,
} from '@/features/requisitions/lib/requisition';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';

const CHAM_OPERATOR = 'CHAM';
const TB_PROGRAM = 'tb';

export const isMalawiTbProgram = (code: string | null | undefined) => code === TB_PROGRAM;

export type MalawiLineDefaults = { zeroApprovedQuantity: boolean };

export function malawiLineDefaults(
  operatorCode: string | null | undefined,
  programCode: string | null | undefined,
): MalawiLineDefaults {
  return {
    zeroApprovedQuantity:
      operatorCode === CHAM_OPERATOR && !!programCode && !isMalawiTbProgram(programCode),
  };
}

export function defaultMalawiLine<Line extends RequisitionLineItem>(
  line: Line,
  template: RequisitionTemplate,
  defaults?: MalawiLineDefaults,
): Line {
  if (!defaults) return line;
  const eligible = (field: 'approvedQuantity' | 'beginningBalance') => {
    const column = template.columnsMap[field];
    const type = column?.columnDefinition?.columnType;
    return (
      column?.isDisplayed &&
      column.source !== 'CALCULATED' &&
      (!type || type === 'NUMERIC' || type === 'CURRENCY')
    );
  };
  const zeroBalance = line.beginningBalance === undefined && eligible('beginningBalance');
  const zeroApproved =
    defaults.zeroApprovedQuantity &&
    !line.skipped &&
    line.approvedQuantity !== 0 &&
    eligible('approvedQuantity');
  if (!zeroBalance && !zeroApproved) return line;
  return {
    ...line,
    ...(zeroBalance && { beginningBalance: 0 }),
    ...(zeroApproved && { approvedQuantity: 0 }),
  };
}

export function withMalawiLineDefaults(
  record: RequisitionRecord,
  defaults: MalawiLineDefaults,
): RequisitionRecord {
  return {
    ...record,
    requisitionLineItems: record.requisitionLineItems.map((line) =>
      defaultMalawiLine(line, record.template, defaults),
    ),
  };
}
