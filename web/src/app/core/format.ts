/** 605 → "10h 05m" */
export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

export function seriesLabel(name: string | null, pos: string | null): string {
  if (!name) return '';
  return pos ? `${name} #${pos}` : name;
}
