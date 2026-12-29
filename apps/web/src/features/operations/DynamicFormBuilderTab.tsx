import React, { useState } from 'react';
import { Button, Card } from '@custom-erp/ui';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  CheckCircle2,
  Copy,
  Archive,
  Eye,
} from 'lucide-react';
import { FIELD_TYPES, type DynamicFormField, type ProductionFormTemplateDTO } from './productionTypes.js';
import { DynamicFormRenderer } from './DynamicFormRenderer.js';

export function DynamicFormBuilderTab({
  forms,
  onCreateForm,
  onSaveFields,
  onPublish,
  onDuplicate,
  onArchive,
}: {
  forms: ProductionFormTemplateDTO[];
  onCreateForm: (payload: { code: string; name: string; description?: string; departmentCode?: string; stageCode?: string }) => void;
  onSaveFields: (templateId: string, fields: DynamicFormField[]) => void;
  onPublish: (templateId: string) => void;
  onDuplicate: (templateId: string) => void;
  onArchive: (templateId: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(forms[0]?.id ?? '');
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDept, setNewDept] = useState('PROD');
  const [newStage, setNewStage] = useState('PROCESSING');

  const activeForm = forms.find((f) => f.id === selectedId) ?? forms[0];
  const latestVersion = activeForm?.versions?.[0];
  const [draftFields, setDraftFields] = useState<DynamicFormField[]>(latestVersion?.fieldsJson ?? []);
  const [previewValues, setPreviewValues] = useState<Record<string, unknown>>({});

  // Sync draftFields when switching active form
  React.useEffect(() => {
    if (latestVersion) {
      setDraftFields(latestVersion.fieldsJson ?? []);
    }
  }, [activeForm?.id, latestVersion?.id]);

  function addField() {
    const idx = draftFields.length + 1;
    setDraftFields([
      ...draftFields,
      {
        key: `field_${idx}`,
        label: `Custom Field ${idx}`,
        type: 'text',
        required: false,
        displayOrder: idx,
      },
    ]);
  }

  function moveField(idx: number, dir: -1 | 1) {
    const next = [...draftFields];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target]!, next[idx]!];
    setDraftFields(next.map((f, i) => ({ ...f, displayOrder: i + 1 })));
  }

  return (
    <div className="space-y-4">
      {/* Create New Production Form */}
      <Card title="Create Universal Production Form">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
          <input
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder="Form Code (e.g. FORM-WEAVE-01)"
            className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs"
          />
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Form Name (e.g. Weaving Shift Log)"
            className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs sm:col-span-2"
          />
          <input
            value={newDept}
            onChange={(e) => setNewDept(e.target.value)}
            placeholder="Dept (PROD)"
            className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs"
          />
          <div className="flex gap-1.5">
            <input
              value={newStage}
              onChange={(e) => setNewStage(e.target.value)}
              placeholder="Stage"
              className="w-24 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-2 text-xs"
            />
            <Button
              size="sm"
              className="flex-1"
              disabled={!newCode.trim() || !newName.trim()}
              onClick={() => {
                onCreateForm({ code: newCode, name: newName, departmentCode: newDept, stageCode: newStage });
                setNewCode('');
                setNewName('');
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Create
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Form Templates List */}
        <div className="space-y-2 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-3 shadow-xs lg:col-span-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#14241E]">Form Templates ({forms.length})</h3>
          {forms.length === 0 ? (
            <p className="text-xs text-[#7A8C84]">No production forms created yet.</p>
          ) : (
            <div className="space-y-1.5">
              {forms.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                    activeForm?.id === f.id
                      ? 'border-[#064E3B] bg-emerald-50/60'
                      : 'border-[#E5DDD0] bg-[#FAF7F2] hover:bg-[#F4EFE6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-[#14241E]">{f.name}</span>
                    <span className="rounded bg-[#FDF4EC] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A4D1A]">
                      {f.status} v{f.activeVersionNo}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#7A8C84]">{f.code} • {f.stageCode ?? 'ALL'}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Center: Field Designer */}
        <div className="space-y-3 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs lg:col-span-5">
          {!activeForm ? (
            <p className="text-xs text-[#7A8C84]">Select or create a form template to design fields.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DDD0] pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-[#14241E]">{activeForm.name}</h3>
                  <div className="text-[11px] text-[#7A8C84]">
                    {activeForm.code} • Version {latestVersion?.versionNo ?? 1} ({latestVersion?.status ?? 'DRAFT'})
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="secondary" onClick={addField}>
                    <Plus className="h-3.5 w-3.5" /> Add Field
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => onSaveFields(activeForm.id, draftFields)}>
                    <Save className="h-3.5 w-3.5" /> Save Draft
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => onPublish(activeForm.id)}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Publish
                  </Button>
                </div>
              </div>

              <div className="flex gap-2 text-xs">
                <button type="button" onClick={() => onDuplicate(activeForm.id)} className="inline-flex items-center gap-1 text-[#9A4D1A] hover:underline">
                  <Copy className="h-3 w-3" /> Duplicate
                </button>
                <button type="button" onClick={() => onArchive(activeForm.id)} className="inline-flex items-center gap-1 text-[#7A8C84] hover:text-rose-700">
                  <Archive className="h-3 w-3" /> Archive
                </button>
              </div>

              <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
                {draftFields.map((fld, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#064E3B]">#{idx + 1}</span>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => moveField(idx, -1)} className="rounded p-1 hover:bg-[#E5DDD0]"><ArrowUp className="h-3 w-3" /></button>
                        <button type="button" onClick={() => moveField(idx, 1)} className="rounded p-1 hover:bg-[#E5DDD0]"><ArrowDown className="h-3 w-3" /></button>
                        <button type="button" onClick={() => setDraftFields(draftFields.filter((_, i) => i !== idx))} className="rounded p-1 text-rose-700 hover:bg-rose-50"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={fld.label}
                        placeholder="Label"
                        onChange={(e) => {
                          const next = [...draftFields];
                          next[idx] = { ...fld, label: e.target.value };
                          setDraftFields(next);
                        }}
                        className="rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs"
                      />
                      <input
                        value={fld.key}
                        placeholder="field_key"
                        onChange={(e) => {
                          const next = [...draftFields];
                          next[idx] = { ...fld, key: e.target.value.replace(/\s+/g, '_').toLowerCase() };
                          setDraftFields(next);
                        }}
                        className="rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 font-mono text-xs"
                      />
                      <select
                        value={fld.type}
                        onChange={(e) => {
                          const next = [...draftFields];
                          next[idx] = { ...fld, type: e.target.value };
                          setDraftFields(next);
                        }}
                        className="rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs"
                      >
                        {FIELD_TYPES.map((ft) => (
                          <option key={ft.value} value={ft.value}>{ft.label}</option>
                        ))}
                      </select>
                      <label className="flex items-center gap-1.5 px-1">
                        <input
                          type="checkbox"
                          checked={Boolean(fld.required)}
                          onChange={(e) => {
                            const next = [...draftFields];
                            next[idx] = { ...fld, required: e.target.checked };
                            setDraftFields(next);
                          }}
                        />
                        <span>Mandatory</span>
                      </label>
                    </div>

                    {(fld.type === 'dropdown' || fld.type === 'multiselect' || fld.type === 'radio') && (
                      <input
                        value={(fld.options ?? []).join(', ')}
                        placeholder="Options (comma-separated, e.g. Grade A, Grade B)"
                        onChange={(e) => {
                          const next = [...draftFields];
                          next[idx] = { ...fld, options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) };
                          setDraftFields(next);
                        }}
                        className="w-full rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-xs"
                      />
                    )}

                    {fld.type === 'calculated' && (
                      <input
                        value={fld.formula ?? ''}
                        placeholder="Formula e.g. {{good_qty}} + {{rework_qty}}"
                        onChange={(e) => {
                          const next = [...draftFields];
                          next[idx] = { ...fld, formula: e.target.value };
                          setDraftFields(next);
                        }}
                        className="w-full rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 font-mono text-xs"
                      />
                    )}

                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        value={fld.conditionalFieldKey ?? ''}
                        placeholder="Show if field key..."
                        onChange={(e) => {
                          const next = [...draftFields];
                          next[idx] = { ...fld, conditionalFieldKey: e.target.value || undefined };
                          setDraftFields(next);
                        }}
                        className="rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-[11px]"
                      />
                      <select
                        value={fld.conditionalOperator ?? 'equals'}
                        onChange={(e) => {
                          const next = [...draftFields];
                          next[idx] = { ...fld, conditionalOperator: e.target.value as 'equals' | 'not_equals' | 'contains' };
                          setDraftFields(next);
                        }}
                        className="rounded border border-[#E5DDD0] bg-[#FFFDF9] px-1.5 py-1 text-[11px]"
                      >
                        <option value="equals">equals</option>
                        <option value="not_equals">not equals</option>
                        <option value="contains">contains</option>
                      </select>
                      <input
                        value={fld.conditionalValue ?? ''}
                        placeholder="Value..."
                        onChange={(e) => {
                          const next = [...draftFields];
                          next[idx] = { ...fld, conditionalValue: e.target.value };
                          setDraftFields(next);
                        }}
                        className="rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-1 text-[11px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Right: Live Interactive Preview */}
        <div className="space-y-3 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4 shadow-xs lg:col-span-4">
          <div className="flex items-center gap-2 border-b border-[#E5DDD0] pb-2">
            <Eye className="h-4 w-4 text-[#B8652B]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#14241E]">Live Form Preview</h3>
          </div>
          {draftFields.length === 0 ? (
            <p className="text-xs text-[#7A8C84]">Add fields on the left to preview operator input.</p>
          ) : (
            <DynamicFormRenderer
              fields={draftFields}
              values={previewValues}
              onChange={setPreviewValues}
            />
          )}
        </div>
      </div>
    </div>
  );
}
