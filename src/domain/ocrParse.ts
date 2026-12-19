import { luhnValid } from './cards';

export interface CardOcrResult {
  number?: string;
  expiry?: string;
  holder?: string;
}

const NOT_A_NAME = /VALID|THRU|FROM|UNTIL|BANK|DEBIT|CREDIT|CARD|VISA|MASTERCARD|PLATINUM|GOLD|MEMBER|SINCE|CLASSIC|WORLD|BUSINESS|ELECTRON/;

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
  const holder = lines.find(
    (l) => /^[A-Z][A-Z .'-]{3,30}[A-Z]$/.test(l) && l.includes(' ') && !NOT_A_NAME.test(l)
  );
  if (holder) out.holder = holder.replace(/\s+/g, ' ');

  return out;
}
