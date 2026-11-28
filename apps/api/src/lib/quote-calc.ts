export interface QuoteLineInput {
  quantity: number;
  unitPrice: number;
  discountPct?: number;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calcQuote(items: QuoteLineInput[], vatRate: number) {
  let subtotal = 0;
  let discountTotal = 0;
  const lines = items.map((i) => {
    const gross = Number(i.quantity) * Number(i.unitPrice);
    const disc = gross * (Number(i.discountPct || 0) / 100);
    subtotal += gross;
    discountTotal += disc;
    return { lineTotal: r2(gross - disc) };
  });
  const net = subtotal - discountTotal;
  const vatTotal = r2(net * (Number(vatRate) / 100));
  return {
    lines,
    subtotal: r2(subtotal),
    discountTotal: r2(discountTotal),
    vatTotal,
    total: r2(net + vatTotal),
  };
}
