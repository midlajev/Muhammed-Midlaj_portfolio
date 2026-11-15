"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import type { ActionResult } from "@/lib/guard";
import { Alert, Button, Input, Select, Table, Td, Th } from "@/components/ui";
import { fmtAED } from "@/lib/money";

type Line = {
  key: string; section: string; rate_item_id: string | null; description: string; uom: string; quantity: number;
  material_cost: number; labour_cost: number; subcontract_cost: number; overhead_pct: number; is_optional: boolean;
};
type RateItem = { id: string; code: string; name: string; uom: string; category: string | null; material_rate: number; labour_rate: number; subcontract_rate: number; overhead_pct: number };

const unitCost = (l: Line) => (l.material_cost + l.labour_cost + l.subcontract_cost) * (1 + l.overhead_pct / 100);
const sell = (l: Line, m: number) => Math.round(unitCost(l) * (1 + m / 100));
const toAED = (fils: number) => (fils / 100).toFixed(2);
const fromAED = (v: string) => Math.max(0, Math.round(Number(v || 0) * 100));
let seq = 0;
const key = () => `n${++seq}`;

export function BoqEditor({ id, initial, margin: initialMargin, rateItems, locked, canApprove, action }: {
  id: string; initial: Omit<Line, "key">[]; margin: number; rateItems: RateItem[]; locked: boolean; canApprove: boolean;
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
}) {
  const [lines, setLines] = useState<Line[]>(() => initial.map((l) => ({ ...l, key: key() })));
  const [margin, setMargin] = useState(initialMargin);
  const [section, setSection] = useState(initial.at(-1)?.section ?? "General");
  const [state, formAction, pending] = useActionState(action, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const intentRef = useRef<HTMLInputElement>(null);
  // Set the intent explicitly, then submit: doesn't depend on the browser passing the clicked button's value.
  const submit = (intent: "save" | "approve") => {
    if (!intentRef.current || !formRef.current) return;
    intentRef.current.value = intent;
    formRef.current.requestSubmit();
  };

  const totals = useMemo(() => {
    let cost = 0, sellT = 0, optional = 0;
    for (const l of lines) {
      const s = Math.round(l.quantity * sell(l, margin));
      if (l.is_optional) { optional += s; continue; }
      cost += Math.round(l.quantity * unitCost(l));
      sellT += s;
    }
    return { cost, sell: sellT, optional, margin: sellT - cost, pct: sellT ? ((sellT - cost) / sellT) * 100 : 0 };
  }, [lines, margin]);

  const sections = [...new Set(lines.map((l) => l.section))];
  const update = (k: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));
  const remove = (k: string) => setLines((ls) => ls.filter((l) => l.key !== k));
  const addFromRate = (rid: string) => {
    const r = rateItems.find((x) => x.id === rid);
    if (!r) return;
    setLines((ls) => [...ls, { key: key(), section, rate_item_id: r.id, description: r.name, uom: r.uom, quantity: 1,
      material_cost: r.material_rate, labour_cost: r.labour_rate, subcontract_cost: r.subcontract_rate, overhead_pct: Number(r.overhead_pct), is_optional: false }]);
  };
  const addBlank = () => setLines((ls) => [...ls, { key: key(), section, rate_item_id: null, description: "", uom: "nos", quantity: 1,
    material_cost: 0, labour_cost: 0, subcontract_cost: 0, overhead_pct: 0, is_optional: false }]);

  const payload = JSON.stringify(lines.map(({ key: _k, ...l }) => l));
  const byCategory = rateItems.reduce<Record<string, RateItem[]>>((acc, r) => { (acc[r.category ?? "Other"] ??= []).push(r); return acc; }, {});

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={id} />
      <input ref={intentRef} type="hidden" name="intent" defaultValue="save" />
      <input type="hidden" name="lines" value={payload} />
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert tone="success">{state.ok}</Alert>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="Cost (incl. overhead)" value={fmtAED(totals.cost)} />
        <Tile label="Sell, excl. VAT" value={fmtAED(totals.sell)} />
        <Tile label="Gross margin" value={`${fmtAED(totals.margin)} · ${totals.pct.toFixed(1)}%`} />
        <Tile label="VAT 5%" value={fmtAED(Math.round(totals.sell * 0.05))} />
        <Tile label="Optional items" value={fmtAED(totals.optional)} />
      </div>

      {!locked && (
        <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 md:flex-row md:items-end">
          <label className="flex flex-col gap-1 text-sm md:w-48">
            <span className="font-medium text-ink-2">Markup on cost %</span>
            <Input type="number" step="0.5" min={-50} max={100} name="margin_pct" value={margin} onChange={(e) => setMargin(Number(e.target.value))} />
          </label>
          <label className="flex flex-col gap-1 text-sm md:w-56">
            <span className="font-medium text-ink-2">Add to section</span>
            <Input list="boq-sections" value={section} onChange={(e) => setSection(e.target.value)} />
            <datalist id="boq-sections">{sections.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="font-medium text-ink-2">Add item from rate library</span>
            <Select value="" onChange={(e) => addFromRate(e.target.value)} aria-label="Add item from rate library">
              <option value="">Choose a rate item…</option>
              {Object.entries(byCategory).map(([cat, items]) => (
                <optgroup key={cat} label={cat}>
                  {items.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.name} ({r.uom})</option>)}
                </optgroup>
              ))}
            </Select>
          </label>
          <Button type="button" variant="secondary" onClick={addBlank}>Add blank line</Button>
        </div>
      )}
      {locked && <input type="hidden" name="margin_pct" value={margin} />}

      <div className="rounded-card border border-line bg-surface p-4">
        {lines.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No lines yet. Pick items from the rate library above, or add a blank line.</p>
        ) : (
          <Table caption="BOQ lines" head={
            <tr><Th>Section</Th><Th className="min-w-64">Description</Th><Th>Unit</Th><Th className="text-right">Qty</Th>
              <Th className="text-right">Material</Th><Th className="text-right">Labour</Th><Th className="text-right">Subcon</Th><Th className="text-right">OH %</Th>
              <Th className="text-right">Sell rate</Th><Th className="text-right">Amount</Th><Th>Optional</Th>{!locked && <Th><span className="sr-only">Remove</span></Th>}</tr>
          }>
            {lines.map((l, i) => {
              const n = (label: string) => `${label}, line ${i + 1}`;
              return (
                <tr key={l.key}>
                  <Td><Input aria-label={n("Section")} className="w-32" value={l.section} disabled={locked} onChange={(e) => update(l.key, { section: e.target.value })} /></Td>
                  <Td><Input aria-label={n("Description")} value={l.description} disabled={locked} onChange={(e) => update(l.key, { description: e.target.value })} /></Td>
                  <Td><Input aria-label={n("Unit")} className="w-16" value={l.uom} disabled={locked} onChange={(e) => update(l.key, { uom: e.target.value })} /></Td>
                  <Td><Input aria-label={n("Quantity")} className="w-24 text-right" type="number" min={0} step="any" value={l.quantity} disabled={locked} onChange={(e) => update(l.key, { quantity: Math.max(0, Number(e.target.value)) })} /></Td>
                  <Td><Money label={n("Material rate")} v={l.material_cost} disabled={locked} on={(v) => update(l.key, { material_cost: v })} /></Td>
                  <Td><Money label={n("Labour rate")} v={l.labour_cost} disabled={locked} on={(v) => update(l.key, { labour_cost: v })} /></Td>
                  <Td><Money label={n("Subcontract rate")} v={l.subcontract_cost} disabled={locked} on={(v) => update(l.key, { subcontract_cost: v })} /></Td>
                  <Td><Input aria-label={n("Overhead percent")} className="w-16 text-right" type="number" min={0} max={100} step="0.5" value={l.overhead_pct} disabled={locked} onChange={(e) => update(l.key, { overhead_pct: Number(e.target.value) })} /></Td>
                  <Td className="tabular whitespace-nowrap text-right">{toAED(sell(l, margin))}</Td>
                  <Td className="tabular whitespace-nowrap text-right font-medium">{toAED(Math.round(l.quantity * sell(l, margin)))}</Td>
                  <Td className="text-center"><input aria-label={n("Optional")} type="checkbox" checked={l.is_optional} disabled={locked} onChange={(e) => update(l.key, { is_optional: e.target.checked })} /></Td>
                  {!locked && <Td><Button type="button" variant="ghost" aria-label={n("Remove")} onClick={() => remove(l.key)}>Remove</Button></Td>}
                </tr>
              );
            })}
          </Table>
        )}
      </div>

      {!locked && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => submit("save")}>{pending ? "Saving…" : "Save draft"}</Button>
          {canApprove && <Button type="button" disabled={pending || lines.length === 0} onClick={() => submit("approve")}>Save and approve</Button>}
          <p className="self-center text-xs text-muted">Amounts in AED, excluding VAT. Approving locks this version.</p>
        </div>
      )}
    </form>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="tabular mt-0.5 font-semibold">{value}</p>
    </div>
  );
}

function Money({ v, on, disabled, label }: { v: number; on: (fils: number) => void; disabled: boolean; label: string }) {
  const [text, setText] = useState(toAED(v));
  return <Input aria-label={label} className="w-24 text-right" inputMode="decimal" value={text} disabled={disabled}
    onChange={(e) => { setText(e.target.value); on(fromAED(e.target.value)); }} onBlur={() => setText(toAED(v))} />;
}
