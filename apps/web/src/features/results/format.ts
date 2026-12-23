/** Einheitliche Zahlen- und Datumsformatierung (de-DE) für Auswertung und Quellen. */

const decimal1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const decimal2 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

const clean = (value: number): number => (Math.abs(value) < 1e-9 ? 0 : value);

export function formatPercent(value: number): string {
  return `${decimal1.format(clean(value))} %`;
}

export function formatNumber(value: number): string {
  return decimal2.format(clean(value));
}

/** Vorzeichenbehaftete Position, z. B. "+1,5" oder "−2". */
export function formatSigned(value: number): string {
  const v = clean(value);
  const text = decimal2.format(v);
  if (v > 0) return `+${text}`;
  return text.replace('-', '−');
}

/** ISO-Datum (JJJJ-MM-TT, optional mit Uhrzeit) → TT.MM.JJJJ. */
export function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const [, year, month, day] = match;
  return year && month && day ? `${day}.${month}.${year}` : iso;
}
