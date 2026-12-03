export function formatMoney(amount: number, currencyCode = "IDR"): string {
  if (currencyCode === "IDR") {
    return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
  }).format(amount);
}

export function formatBpsPercent(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2)}%`;
}

export function buildCartKey(
  itemId: string,
  optionIds: string[],
  specialInstructions = ""
): string {
  const sorted = [...optionIds].sort().join(",");
  return `${itemId}::${sorted}::${specialInstructions.trim().toLowerCase()}`;
}

export function normalizeDraftCode(input: string): string {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, "");
  if (cleaned.startsWith("QMT-")) return cleaned;
  if (cleaned.startsWith("QMT") && cleaned.length === 9) {
    return `QMT-${cleaned.slice(3)}`;
  }
  if (/^[A-Z0-9]{6}$/.test(cleaned)) {
    return `QMT-${cleaned}`;
  }
  return cleaned;
}

export function formatTimeShort(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    hour12: false,
    dateStyle: "short",
    timeStyle: "short",
  });
}
