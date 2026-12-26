// Amounts are integers in hundredths of the currency (IDR 25.000 -> 2500000).

/** Parse user input such as "1.234.567,50", "1,234,567.50", "25000" or "-Rp 25.000". */
export function parseAmount(input: string): number | null {
  let s = input.replace(/rp|idr|\s/gi, "");
  if (!s) return null;
  let sign = 1;
  if (s.startsWith("-")) {
    sign = -1;
    s = s.slice(1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  const lastSep = Math.max(lastDot, lastComma);
  let intPart = s;
  let frac = "";
  if (lastSep >= 0) {
    const after = s.slice(lastSep + 1);
    const sepChar = s[lastSep];
    const sameSepCount = s.split(sepChar).length - 1;
    // Treat the last separator as decimal when both kinds appear, or when it
    // appears once with 1-2 digits after it. Otherwise it is a thousands mark.
    const isDecimal =
      (lastDot >= 0 && lastComma >= 0) || (sameSepCount === 1 && after.length <= 2);
    if (isDecimal) {
      intPart = s.slice(0, lastSep);
      frac = after;
    }
  }
  intPart = intPart.replace(/[.,]/g, "");
  if (!/^\d*$/.test(intPart) || !/^\d{0,2}$/.test(frac)) return null;
  const whole = Number(intPart || "0");
  const cents = Number(frac.padEnd(2, "0") || "0");
  const value = whole * 100 + cents;
  return Number.isSafeInteger(value) ? sign * value : null;
}

/** Format hundredths as "Rp1.234.567", showing decimals only when present. */
export function formatAmount(minor: number, currency = "IDR"): string {
  const hasFraction = minor % 100 !== 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}
