import { categoryDef } from './categories';
import { detectNetwork, NETWORK_LABEL, type CardNetwork } from './cards';
import {
  dayDiff,
  eventStatus,
  expiryStatus,
  formatDate,
  formatMonthYear,
  formatTime,
  hasTime,
  parseCardExpiry,
  parseDateTime,
  relativeDay,
  type EventStatus,
  type ExpiryStatus,
} from './dates';
import { lastFour } from './fields';
import type { FieldRole, VaultField, VaultItem } from './types';

export function fieldByRole(item: Pick<VaultItem, 'fields'>, role: FieldRole): VaultField | undefined {
  return item.fields.find((f) => f.role === role && f.value.trim() !== '');
}

/**
 * Everything the list and detail views need to present an item, derived once
 * per item revision (see store selectors) rather than on every render.
 */
export interface ItemSummary {
  id: string;
  title: string;
  /** One line under the title: masked number, route, venue… never a secret. */
  line: string;
  network: CardNetwork | null;
  last4: string;
  holder?: string;
  issuer?: string;
  from?: string;
  to?: string;
  venue?: string;
  seat?: string;
  expiresAt?: Date;
  expiry?: ExpiryStatus;
  when?: Date;
  whenHasTime: boolean;
  event?: EventStatus;
  /** Calendar days from today until `when` (negative if past). */
  daysAway?: number;
  /** Short badge: "Expires in 3 weeks", "Tomorrow", "Expired"… */
  badge?: { text: string; tone: 'neutral' | 'accent' | 'warning' | 'danger' };
  /** Lower-cased haystack for search. Contains no sensitive values. */
  search: string;
}

export function summarize(item: VaultItem, now = new Date()): ItemSummary {
  const def = categoryDef(item.category);
  const number = fieldByRole(item, 'number');
  const network = item.category === 'payment_card' && number ? detectNetwork(number.value) : null;
  const last4 = number && number.sensitive ? lastFour(number.value) : '';

  const holder = fieldByRole(item, 'holder')?.value;
  const issuer = fieldByRole(item, 'issuer')?.value;
  const from = fieldByRole(item, 'from')?.value;
  const to = fieldByRole(item, 'to')?.value;
  const venue = fieldByRole(item, 'venue')?.value;
  const seat = fieldByRole(item, 'seat')?.value;

  const expiryField = fieldByRole(item, 'expiry');
  const expiresAt = expiryField
    ? expiryField.kind === 'expiry'
      ? parseCardExpiry(expiryField.value) ?? undefined
      : parseDateTime(expiryField.value) ?? undefined
    : undefined;
  const expiry = expiresAt ? expiryStatus(expiresAt, now) : undefined;

  const whenField = fieldByRole(item, 'when');
  const when = whenField ? parseDateTime(whenField.value) ?? undefined : undefined;
  const whenHasTime = whenField ? hasTime(whenField.value) : false;
  const event = when ? eventStatus(when, now) : undefined;
  const daysAway = when ? dayDiff(now, when) : undefined;

  // ---- secondary line
  const parts: string[] = [];
  if (def.shape === 'ticket') {
    if (from && to) parts.push(`${from} → ${to}`);
    else if (venue) parts.push(venue);
    if (when) parts.push(whenHasTime ? `${formatDate(when)}, ${formatTime(when)}` : formatDate(when));
  } else {
    // "Visa •••• 1111, expires Mar 2027": the identity reads as one phrase.
    const name = network ? NETWORK_LABEL[network] : (issuer ?? def.label);
    const tail = last4 ? `•••• ${last4}` : number && !number.sensitive && number.value ? number.value : '';
    parts.push(tail ? `${name} ${tail}` : name);
    // Expired / expiring cards get a badge instead.
    if (expiresAt && expiry === 'valid') parts.push(`expires ${formatMonthYear(expiresAt)}`);
  }

  // ---- badge
  let badge: ItemSummary['badge'];
  if (expiresAt && expiry === 'expired') badge = { text: 'Expired', tone: 'danger' };
  else if (expiresAt && expiry === 'expiring') badge = { text: `Expires ${relativeDay(expiresAt, now).toLowerCase()}`, tone: 'warning' };
  else if (when && event) {
    if (event === 'now') badge = { text: 'Now', tone: 'accent' };
    else if (event === 'today') badge = { text: whenHasTime ? `Today ${formatTime(when)}` : 'Today', tone: 'accent' };
    else if (event === 'soon') badge = { text: relativeDay(when, now), tone: 'accent' };
    else if (event === 'past') badge = { text: 'Past', tone: 'neutral' };
  }

  // ---- search haystack (never includes sensitive values; last 4 is fine)
  const hay = [
    item.title,
    item.subtitle,
    def.label,
    network ? NETWORK_LABEL[network] : '',
    last4,
    item.notes,
    ...item.fields.filter((f) => !f.sensitive).map((f) => f.value),
  ];

  return {
    id: item.id,
    title: item.title,
    line: parts.join(', '),
    network,
    last4,
    holder,
    issuer,
    from,
    to,
    venue,
    seat,
    expiresAt,
    expiry,
    when,
    whenHasTime,
    event,
    daysAway,
    badge,
    search: hay.filter(Boolean).join('\n').toLowerCase(),
  };
}

/** Every whitespace-separated token in the query must appear somewhere. */
export function matchesQuery(summary: Pick<ItemSummary, 'search'>, query: string): boolean {
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return tokens.every((t) => summary.search.includes(t));
}
