export function fmtInt(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString("en-US");
}

export function fmtScore(n: number): string {
  return fmtInt(n).padStart(8, "0");
}

export function fmtTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function fmtPp(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  return v.toFixed(digits);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
