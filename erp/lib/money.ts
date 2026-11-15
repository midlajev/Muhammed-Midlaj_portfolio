// Money is integer fils (1 AED = 100 fils) everywhere. Convert only at the edges.

export function toFils(aed: number | string): number {
  const n = typeof aed === "string" ? Number(aed.replace(/,/g, "")) : aed;
  if (!Number.isFinite(n)) throw new Error(`not a number: ${aed}`);
  return Math.round(n * 100);
}

export function fmtAED(fils: number | null | undefined, opts: { currency?: string; sign?: boolean } = {}): string {
  const v = Number(fils ?? 0) / 100;
  const s = v.toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const prefix = opts.sign && v > 0 ? "+" : "";
  return `${opts.currency ?? "AED"} ${prefix}${s}`;
}

export function fmtQty(q: number | null | undefined): string {
  return Number(q ?? 0).toLocaleString("en-AE", { maximumFractionDigits: 3 });
}

/** VAT on one line, rounded half-up to the fils (see architecture.md, VAT rounding). */
export function vatFils(baseFils: number, ratePct: number): number {
  return Math.round((baseFils * ratePct) / 100);
}

/** qty x unit price in fils, rounded to the fils. */
export function lineFils(qty: number, unitFils: number): number {
  return Math.round(qty * unitFils);
}

export function pctOf(totalFils: number, pct: number): number {
  return Math.round((totalFils * pct) / 100);
}
