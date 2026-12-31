export function count(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function percent(numerator: number, denominator: number): string {
  return denominator ? `${Math.round(100 * numerator / denominator)}%` : '-';
}

export function ratio(numerator: number, denominator: number): string {
  return denominator ? `${percent(numerator, denominator)} (${count(numerator)} of ${count(denominator)})` : '-';
}

export function median(values: number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (!sorted.length) return null;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function width(value: number, max: number): string {
  return `${max ? 100 * value / max : 0}%`;
}
