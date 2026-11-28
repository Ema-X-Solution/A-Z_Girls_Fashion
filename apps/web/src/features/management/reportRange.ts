// Cairo calendar helpers shared by the report screens: the API expects UTC
// instants that land exactly on the chosen Egyptian day boundaries.
export const localDate = (v: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(v);

export function boundary(day: string, end = false) {
  const target = end
    ? new Date(new Date(day + "T00:00:00Z").getTime() + 86400000)
        .toISOString()
        .slice(0, 10)
    : day;
  const center = new Date(target + "T00:00:00Z").getTime();
  let low = center - 18 * 3600000,
    high = center + 18 * 3600000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (localDate(new Date(mid)) >= target) high = mid;
    else low = mid;
  }
  return new Date(high - (end ? 1 : 0)).toISOString();
}

export const rangeValid = (from: string, to: string) =>
  !!from &&
  !!to &&
  from <= to &&
  new Date(to).getTime() - new Date(from).getTime() < 366 * 86400000;
