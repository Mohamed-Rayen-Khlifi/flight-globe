// Visa category + cost estimates for a Tunisian passport. Pure (fx passed in).
// Costs are the real all-in picture: government fee PLUS the unavoidable
// extras people forget to budget — visa-centre service fees (TLScontact/VFS),
// biometrics, mandatory travel insurance. Updated Aug 2026.

// Visa category for a Tunisian passport → label + pill color class.
// blue = eVisa / on arrival, red = full visa, yellow = eTA, green = visa free.
export function visaInfo(raw) {
  if (raw == null || raw === '-1') return null;
  if (/^\d+$/.test(raw)) return { label: `Visa free · ${raw} days`, cls: 'visa-green', cat: 'free' };
  const map = {
    'visa free': { label: 'Visa free', cls: 'visa-green', cat: 'free' },
    'visa on arrival': { label: 'Visa on arrival', cls: 'visa-blue', cat: 'arrival' },
    'e-visa': { label: 'eVisa', cls: 'visa-blue', cat: 'evisa' },
    eta: { label: 'eTA required', cls: 'visa-yellow', cat: 'eta' },
    'visa required': { label: 'Visa required', cls: 'visa-red', cat: 'required' },
    'no admission': { label: 'No admission', cls: 'visa-red', cat: 'required' },
  };
  return map[raw] ?? null;
}

const SCHENGEN = new Set(['at','be','bg','hr','cz','dk','ee','fi','fr','de','gr','hu','is','it','lv','li','lt','lu','mt','nl','no','pl','pt','ro','sk','si','es','se','ch']);

// fee: government fee. extras: typical unavoidable add-ons. note: what the
// extras are. Fees as of Aug 2026 for TN applicants; verify before applying.
const SCHENGEN_FEES = {
  fee: [90, 'EUR'],
  extras: [55, 'EUR'],
  note: 'TLS/VFS service + mandatory insurance',
};
const KNOWN_FEES = {
  us: { fee: [185, 'USD'], note: 'MRV fee; embassy interview in Tunis' },
  gb: { fee: [127, 'GBP'], extras: [45, 'GBP'], note: 'TLScontact service fee' },
  ca: { fee: [100, 'CAD'], extras: [85, 'CAD'], note: 'biometrics' },
  au: { fee: [195, 'AUD'] }, // online, no visa centre
  nz: { fee: [341, 'NZD'], extras: [100, 'NZD'], note: 'IVL + service' },
  ie: { fee: [60, 'EUR'], extras: [25, 'EUR'], note: 'VFS service fee' },
  in: { fee: [25, 'USD'] }, // 30-day eVisa
  cn: { fee: [60, 'USD'], extras: [25, 'USD'], note: 'visa centre service' },
  sa: { fee: [300, 'SAR'], extras: [140, 'SAR'], note: 'mandatory insurance' },
  ae: { fee: [350, 'AED'], note: 'via sponsor/airline, varies' },
  qa: { fee: [100, 'QAR'], note: 'Hayya eVisa' },
  th: { fee: [2000, 'THB'], note: 'on arrival, cash only' },
  jo: { fee: [40, 'JOD'], note: 'on arrival' },
  eg: { fee: [25, 'USD'], note: 'consular' },
  mx: { fee: [54, 'USD'], note: 'consular' },
  kh: { fee: [30, 'USD'], extras: [6, 'USD'], note: 'eVisa processing' },
  vn: { fee: [25, 'USD'] }, // eVisa
  id: { fee: [500000, 'IDR'], note: 'VoA / e-VoA' },
  lk: { fee: [50, 'USD'] }, // ETA
  ke: { fee: [34, 'USD'] }, // eTA
  ng: { fee: [25, 'USD'], extras: [20, 'USD'], note: 'processing fees' },
  za: { fee: [36, 'EUR'], extras: [30, 'EUR'], note: 'VFS service fee' },
  ru: { fee: [52, 'USD'], extras: [30, 'USD'], note: 'e-visa / centre fee' },
  kr: { fee: [40, 'USD'], extras: [15, 'USD'], note: 'KVAC service fee' },
};

// Rough all-in visa cost in TND: government fee + extras summed into one
// number, converted via live FX. Category ballparks (already including
// typical extras) elsewhere. fx = rates per 1 TND.
export function visaCost(iso2, cat, fx) {
  if (cat === 'free') return 'Free';
  const entry = SCHENGEN.has(iso2) ? SCHENGEN_FEES : KNOWN_FEES[iso2];
  if (entry) {
    const cur = entry.fee[1]; // fee and extras always share the currency
    const total = entry.fee[0] + (entry.extras?.[0] ?? 0);
    return fx[cur] ? `≈ ${Math.round(total / fx[cur])} TND` : `≈ ${total} ${cur}`;
  }
  // Category medians for everything not listed above, checked against the
  // actual bucket members (eVisa: Georgia/Armenia/Oman-tier fees $25–50;
  // on-arrival: Jordan/Nepal/Laos-tier $30–50; required: Mexico/Serbia/
  // Azerbaijan-tier consular $50–90 plus service costs).
  return {
    evisa: '~100–170 TND (est.)',
    arrival: '~90–160 TND (est.)',
    eta: '~90–150 TND (est.)',
    required: '~200–350 TND (est.)',
  }[cat];
}
