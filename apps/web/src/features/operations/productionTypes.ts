export interface DynamicFormField {
  key: string;
  label: string;
  type: string;
  placeholder?: string;
  helpText?: string;
  defaultValue?: string;
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  precision?: number;
  unit?: string;
  options?: string[];
  formula?: string;
  conditionalFieldKey?: string;
  conditionalOperator?: 'equals' | 'not_equals' | 'contains';
  conditionalValue?: string;
  conditionalRequired?: boolean;
  repeatableColumns?: string[];
  displayOrder: number;
}

export interface ProductionFormVersionDTO {
  id: string;
  versionNo: number;
  status: string;
  fieldsJson: DynamicFormField[];
  publishedAt?: string | null;
}

export interface ProductionFormTemplateDTO {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  departmentCode?: string | null;
  stageCode?: string | null;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  activeVersionNo: number;
  versions: ProductionFormVersionDTO[];
}

export interface ProductionRouteDTO {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  industryType: string;
  stages: Array<{
    id: string;
    seqNo: number;
    stageCode: string;
    stageName: string;
    departmentCode?: string | null;
    formTemplateId?: string | null;
    estimatedMinutes: number;
    allowedWastagePct: string;
    qcRequired: boolean;
    isParallel: boolean;
    isOptional: boolean;
    requiresApproval: boolean;
  }>;
}

export interface ProductionPlanDTO {
  id: string;
  planNumber: string;
  sourceType: string;
  itemId: string;
  plannedQty: string;
  uomCode: string;
  priority: string;
  startDate: string;
  dueDate: string;
  status: string;
}

export interface ProductionBatchDTO {
  id: string;
  productionOrderId: string;
  batchNumber: string;
  plannedQty: string;
  completedQty: string;
  rejectedQty: string;
  wastageQty: string;
  reworkQty: string;
  status: string;
}

export interface MachineAllocationDTO {
  id: string;
  productionOrderId: string;
  batchId?: string | null;
  stageCode: string;
  machineId: string;
  shiftCode: string;
  plannedQty: string;
  actualQty: string;
  downtimeMinutes: number;
  downtimeReason?: string | null;
  status: 'ALLOCATED' | 'RUNNING' | 'PAUSED' | 'COMPLETED';
}

export interface ProductionEntryDTO {
  id: string;
  productionOrderId: string;
  batchId?: string | null;
  stageCode: string;
  machineId?: string | null;
  shiftCode: string;
  entryDate: string;
  inputQty: string;
  outputQty: string;
  rejectedQty: string;
  wastageQty: string;
  reworkQty: string;
  downtimeMinutes: number;
  formDataJson: Record<string, unknown>;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED';
  remarks?: string | null;
}

export const FIELD_TYPES: Array<{ value: string; label: string }> = [
  { value: 'text', label: 'Single-line Text' },
  { value: 'textarea', label: 'Multi-line Text' },
  { value: 'number', label: 'Number (Integer)' },
  { value: 'decimal', label: 'Decimal' },
  { value: 'currency', label: 'Currency' },
  { value: 'percentage', label: 'Percentage (%)' },
  { value: 'measurement', label: 'Measurement (with Unit)' },
  { value: 'date', label: 'Date' },
  { value: 'time', label: 'Time' },
  { value: 'datetime', label: 'Date & Time' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'multiselect', label: 'Multi-select Dropdown' },
  { value: 'radio', label: 'Radio Buttons' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'yes_no', label: 'Yes / No' },
  { value: 'toggle', label: 'Toggle Switch' },
  { value: 'barcode', label: 'Barcode / QR Input' },
  { value: 'file', label: 'File / Document Upload' },
  { value: 'image', label: 'Image Attachment' },
  { value: 'employee_select', label: 'Employee Selector' },
  { value: 'machine_select', label: 'Machine Selector' },
  { value: 'product_select', label: 'Product Selector' },
  { value: 'material_select', label: 'Raw Material Selector' },
  { value: 'batch_select', label: 'Batch Selector' },
  { value: 'calculated', label: 'Calculated Field' },
  { value: 'readonly', label: 'Read-only Field' },
  { value: 'section_heading', label: 'Section Heading' },
  { value: 'info_text', label: 'Informational Text' },
  { value: 'repeatable_table', label: 'Table / Repeatable Rows' },
];
