import { luhnValid } from './cards';
import type { Category } from './types';

export interface CardOcrResult {
  number?: string;
  expiry?: string;
  /** YYYY-MM-DD expiry for non-payment card categories whose expiry field is a `date`. */
  expiryDate?: string;
  holder?: string;
  iban?: string;
}

const NOT_A_NAME = /VALID|THRU|FROM|UNTIL|BANK|DEBIT|CREDIT|CARD|VISA|MASTERCARD|PLATINUM|GOLD|MEMBER|SINCE|CLASSIC|WORLD|BUSINESS|ELECTRON/;

const DOC_NOT_A_NAME = new RegExp(
  `${NOT_A_NAME.source}|PASSPORT|DRIVER|LICENCE|LICENSE|IDENTITY|NATIONAL|REPUBLIC|GOVERNMENT|COUNTRY|ISSUED|ISSUE|EXPIRES|EXPIRY|DATE|BIRTH|SIGNATURE|POLICY|INSURANCE|GROUP|PLAN|CLAIM|PROVIDER|HEALTH|ACCOUNT|SAVINGS|CHECKING|IBAN|SWIFT|ROUTING|BRANCH|SORT|CLUB|LOYALTY|REWARDS|TIER|SILVER|BRONZE|ADDRESS|CITY|STATE|POSTAL|MALE|FEMALE|HEIGHT|EYES|CLASS|ORGAN|DONOR|NUMBER|OFFICIAL|DOCUMENT|CERTIFICATE|HOLDER`
);

const NUMBER_PATTERN: Partial<Record<Category, RegExp>> = {
  identity: /\b(?:DOC(?:UMENT)?|ID|PASS(?:PORT)?|LICEN[CS]E|DL|CARD)\s*(?:NO\.?|NUM(?:BER)?|#)?\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-/]{4,20})\b/,
  insurance: /\b(?:POLICY|POL|CERT(?:IFICATE)?|ID|MEMBER)\s*(?:NO\.?|NUM(?:BER)?|#)?\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-/]{4,24})\b/,
  membership: /\b(?:MEMBER(?:SHIP)?|CARD|ID|ACCT|ACCOUNT)\s*(?:NO\.?|NUM(?:BER)?|#)?\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-/]{3,24})\b/,
  bank_account: /\b(?:ACCOUNT|ACCT|A\/C)\s*(?:NO\.?|NUM(?:BER)?|#)?\s*[:\-]?\s*([0-9][0-9\- ]{5,22}[0-9])\b/,
};

const NAME_LABEL = /^(?:FULL\s+NAME|NAME|CARDHOLDER|ACCOUNT\s+HOLDER|INSURED|MEMBER(?:\s+NAME)?)\s*[:\-]?\s*(.*)$/;
const EXPIRY_LABEL = /\b(?:EXP(?:IRES|IRY|\.)?|VALID\s*(?:THRU|UNTIL|TO)|GOOD\s*THRU)\s*[:\-]?\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}\s*[/\-]\s*(?:\d{2}|\d{4}))\b/;

/** ISO 13616 mod-97 IBAN check. */
function ibanValid(raw: string): boolean {
  const s = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const rearranged = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (let i = 0; i < rearranged.length; i++) {
    const code = rearranged.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      rem = (rem * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      rem = (rem * 100 + (code - 55)) % 97;
    } else {
      return false;
    }
  }
  return rem === 1;
}

function toIsoDate(year: number, month: number, day: number): string | undefined {
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function looksLikeName(line: string, blocklist: RegExp): boolean {
  return /^[A-Z][A-Z .'-]{3,30}[A-Z]$/.test(line) && line.includes(' ') && !blocklist.test(line);
}

/**
 * Pulls card number / expiry / cardholder out of raw OCR text. Card numbers
 * must pass the Luhn check so random digit runs (phone numbers, account
 * refs) aren't mistaken for one; the latest-looking MM/YY wins for expiry,
 * since cards often also print a "member since" date.
 */
export function extractCardDetails(text: string): CardOcrResult {
  const out: CardOcrResult = {};
  const upper = text.toUpperCase();

  // Card number: 13–19 digits, allowing single spaces/dashes between groups.
  // OCR commonly reads O→0 and I/l→1 on embossed digits.
  const candidates = upper.replace(/[O]/g, '0').match(/(?:\d[ -]?){12,18}\d/g) ?? [];
  for (const c of candidates) {
    const digits = c.replace(/\D/g, '');
    if (luhnValid(digits)) {
      out.number = digits;
      break;
    }
  }

  let best: { month: number; year: number } | null = null;
  for (const m of upper.matchAll(/\b(0[1-9]|1[0-2])\s?[/\-]\s?(\d{2}|\d{4})\b/g)) {
    const month = Number(m[1]);
    const year = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
    if (!best || year > best.year || (year === best.year && month > best.month)) best = { month, year };
  }
  if (best) out.expiry = `${String(best.month).padStart(2, '0')}/${String(best.year).slice(-2)}`;

  const lines = upper.split('\n').map((l) => l.trim());
  const holder = lines.find((l) => looksLikeName(l, NOT_A_NAME));
  if (holder) out.holder = holder.replace(/\s+/g, ' ');

  return out;
}

/**
 * Extracts details conservatively from OCR text for any card category.
 * Payment cards keep the strict Luhn-checked `extractCardDetails` path;
 * other card types rely on labeled fields, valid IBANs, and stricter name filtering.
 */
export function extractDocumentDetails(text: string, category: Category): CardOcrResult {
  if (category === 'payment_card') return extractCardDetails(text);

  const out: CardOcrResult = {};
  const upper = text.toUpperCase();
  const lines = upper.split('\n').map((l) => l.trim()).filter(Boolean);

  if (category === 'bank_account') {
    for (const m of upper.matchAll(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b/g)) {
      const compact = m[0].replace(/\s+/g, '');
      if (ibanValid(compact)) {
        out.iban = compact;
        break;
      }
    }
  }

  const numRe = NUMBER_PATTERN[category];
  if (numRe) {
    const match = upper.match(numRe);
    const val = match?.[1]?.replace(/\s+/g, ' ').trim();
    if (val && /\d/.test(val)) {
      out.number = category === 'bank_account' ? val.replace(/\D/g, '') : val;
    }
  }

  const expMatch = upper.match(EXPIRY_LABEL);
  if (expMatch) {
    const raw = expMatch[1].replace(/\s+/g, '');
    const ymd = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    const dmy = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    const my = raw.match(/^(\d{1,2})[/\-](\d{2}|\d{4})$/);
    if (ymd) {
      out.expiryDate = toIsoDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
    } else if (dmy) {
      out.expiryDate = toIsoDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    } else if (my) {
      const month = Number(my[1]);
      const year = my[2].length === 2 ? 2000 + Number(my[2]) : Number(my[2]);
      if (month >= 1 && month <= 12) {
        out.expiry = `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`;
      }
    }
  }

  // Prefer a clearly labeled holder/name line, else fall back to the strict heuristic.
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(NAME_LABEL);
    if (!m) continue;
    const inline = m[1].trim();
    const candidate = inline || lines[i + 1]?.trim() || '';
    if (looksLikeName(candidate, DOC_NOT_A_NAME)) {
      out.holder = candidate.replace(/\s+/g, ' ');
      break;
    }
  }
  if (!out.holder) {
    const holder = lines.find((l) => looksLikeName(l, DOC_NOT_A_NAME));
    if (holder) out.holder = holder.replace(/\s+/g, ' ');
  }

  return out;
}
