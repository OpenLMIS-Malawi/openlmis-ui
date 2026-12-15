import type { CurrencySettings } from '@/features/reference-data/lib/types';
import type { RequisitionEditor } from '@/features/requisitions/hooks/use-requisition-form';
import type { RequisitionLine } from '@/features/requisitions/lib/lines';
import type { PatientsData } from '@/features/requisitions/lib/patients';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import type { QuantityUnit } from '@/lib/quantity';

export type GridSearch = {
  detailPage?: number;
  detailSize?: number;
  product?: string;
  skipped?: boolean;
  adjustments?: string;
  addProduct?: boolean;
};
export type GridModel = RequisitionLine & { canSkip: boolean };
export type GridRow = { id: string; category?: string; model?: GridModel };

export type GridEditing = {
  calculation?: { record: RequisitionRecord; months: number; patients: PatientsData };
  patientsEditable?: boolean;
  approver?: boolean;
  editor: RequisitionEditor;
  editable: boolean;
  pending: boolean;
  editableColumns: readonly string[];
  skipLines: boolean;
  skippedFilter: boolean;
  productFilter: boolean;
  addFullSupplyProduct: boolean;
  addNonFullSupplyProduct: boolean;
};

export type GridCellContext = {
  currency: CurrencySettings;
  unit: QuantityUnit;
  formatter: Intl.NumberFormat;
  shortfallLabel: string;
  cards: boolean;
  stockBased: boolean;
  yes: string;
  no: string;
  unavailable: string;
  onAdjustments: (id: string) => void;
};
