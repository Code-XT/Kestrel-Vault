export type CardNetwork =
  | 'visa'
  | 'mastercard'
  | 'amex'
  | 'discover'
  | 'jcb'
  | 'diners'
  | 'unionpay'
  | 'maestro'
  | 'rupay';

export const NETWORK_LABEL: Record<CardNetwork, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  discover: 'Discover',
  jcb: 'JCB',
  diners: 'Diners Club',
  unionpay: 'UnionPay',
  maestro: 'Maestro',
  rupay: 'RuPay',
};

function inRange(prefix: string, lo: number, hi: number, len: number): boolean {
  if (prefix.length < len) return false;
  const n = Number(prefix.slice(0, len));
  return n >= lo && n <= hi;
}

/** Best-effort network detection from the leading digits (IIN ranges). */
export function detectNetwork(value: string): CardNetwork | null {
  const d = value.replace(/\D/g, '');
  if (d.length < 2) return d === '4' ? 'visa' : null;
  if (/^3[47]/.test(d)) return 'amex';
  if (/^(5[1-5])/.test(d) || inRange(d, 2221, 2720, 4)) return 'mastercard';
  if (/^(6011|65|64[4-9])/.test(d)) return 'discover';
  if (/^(508|60|81|82)/.test(d)) return 'rupay';
  if (inRange(d, 3528, 3589, 4)) return 'jcb';
  if (/^(36|38|30[0-5])/.test(d)) return 'diners';
  if (/^62/.test(d)) return 'unionpay';
  if (/^(5018|5020|5038|5893|6304|6759|676[1-3])/.test(d)) return 'maestro';
  if (/^4/.test(d)) return 'visa';
  return null;
}

/** Luhn checksum — catches most typos in a card number. */
export function luhnValid(value: string): boolean {
  const d = value.replace(/\D/g, '');
  if (d.length < 12 || d.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = d.charCodeAt(i) - 48;
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}
