// The kinds of business debbit Pro can set up. One list for the New business page and for admin-pro-onboard, so they never disagree.
// It mirrors debbitOG apps/frappe/debbit_core/debbit_core/business_types/<key>.json (label, line, offers): a new kind there needs a line here.
export type Offer = { key: string; label: string; line: string }
export type BusinessKind = { key: string; label: string; line: string; heading: string; offers: Offer[]; on: string[] }

const VANS = (line: string): Offer => ({ key: 'van_sales', label: 'Sell from vans', line })

// `on`: the switches ticked to begin with, the same ones the server switches on by itself (onboarding.default_offers).
export const KINDS: BusinessKind[] = [
  { key: 'shop', label: 'Shop or mini-mart', line: 'Sells over the counter at a till, including groceries sold by weight.', heading: 'Trade and transport', offers: [], on: [] },
  { key: 'wholesale', label: 'Wholesale and distribution', line: 'Sells by the carton to shops and businesses, delivers with its own vans and gives credit.', heading: 'Trade and transport',
    offers: [VANS('Each van holds its own stock and its own cash until someone else counts it in.')], on: [] },
  { key: 'transport', label: 'Transport and trucking', line: "Carries other businesses' goods in its own and hired trucks, and bills freight.", heading: 'Trade and transport',
    offers: [{ key: 'logistics', label: 'Shipments and trucks', line: 'Shipments, rate cards, truck costs and driver trip pay.' }], on: ['logistics'] },
  { key: 'lpg', label: 'LPG gas distributor', line: 'Delivers full cylinders, takes empties back and holds deposits.', heading: 'Trade and transport',
    offers: [{ key: 'lpg_cylinders', label: 'Gas cylinders', line: 'Full and empty cylinder products and the account for deposits held.' },
      VANS('Each delivery vehicle holds its own stock and its own cash until someone else counts it in.')], on: ['lpg_cylinders'] },
  { key: 'pharmacy', label: 'Pharmacy', line: 'Sells medicines with batches, expiry dates and prescriptions.', heading: 'Health', offers: [], on: [] },
  { key: 'dental', label: 'Dental clinic', line: 'Diary for each dentist, patient records with a tooth chart, treatment plans and bills. A pharmacy can be added later.', heading: 'Health', offers: [], on: [] },
]
export const kindOf = (key: string | null | undefined) => KINDS.find(k => k.key === key)
export const kindLabel = (key: string | null | undefined) => kindOf(key)?.label ?? key ?? ''

/** What one country calls its tax number, and what debbit Pro sets up for it. Countries not listed start with ERPNext's own accounts and tax rates. */
export type CountryNote = { tax: string; example?: string; note: string }
export const COUNTRY_NOTES: Record<string, CountryNote> = {
  India: { tax: 'GSTIN', example: '32ABCDE1234F1Z5', note: "India's GST app is added. The financial year starts on 1 April." },
  Malaysia: { tax: 'SST number', note: 'The MyInvois e-invoice app is added, not yet sending. debbit suggests SST rates; the owner adds the ones that apply.' },
  'Saudi Arabia': { tax: 'VAT number', note: 'The ZATCA e-invoice app is added, not yet sending. debbit suggests VAT rates; the owner adds the ones that apply.' },
  Indonesia: { tax: 'NPWP', example: '01.234.567.8-901.000', note: 'debbit suggests PPN rates; the owner adds the ones that apply. e-Faktur files are uploaded to Coretax by hand.' },
  'United Arab Emirates': { tax: 'TRN', note: 'debbit suggests VAT rates; the owner adds the ones that apply. No e-invoice app yet.' },
  Tanzania: { tax: 'TIN or VRN', note: 'No link to TRA fiscal receipts (EFD or VFD) yet, so the shop keeps using its own fiscal device.' },
}
/** debbit's own markets, listed first. */
export const MAIN_COUNTRIES = ['India', 'Indonesia', 'Malaysia', 'Saudi Arabia', 'Tanzania', 'United Arab Emirates']

/** An Indonesian tax number has 15 or 16 digits (dots, dashes and spaces are fine). Pro refuses others only after the books are made, so check first. */
export const npwpOk = (value: string) => { const d = value.replace(/[.\-\s]/g, ''); return !d || /^\d{15,16}$/.test(d) }
