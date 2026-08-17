// Display formatting. Dates are stored ISO (yyyy-mm-dd) — shown dd/mm/yyyy.
export function fmtDate(isoDate) {
  const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(isoDate);
}
