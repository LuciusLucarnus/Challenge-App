import type { FilmTier, Lang, Purchases } from './types';

export const FILM_TIER_IDS: FilmTier[] = ['720p', '1080p', '1440p', '4k'];

export interface FilmTierDef {
  id: FilmTier;
  /** Short label shown in the quality picker: 720p, 1080p, 1440p, 4K. */
  label: string;
  /** One-time price in US dollars. 0 = free forever. */
  priceUsd: number;
  width: number;
  height: number;
  /** Short side in pixels; compared with the short side of a clip to detect upscaling. */
  short: number;
  /** Target bit rate for the exported file. */
  bitrate: number;
}

export const FILM_TIERS: FilmTierDef[] = [
  { id: '720p', label: '720p', priceUsd: 0, width: 1280, height: 720, short: 720, bitrate: 5_000_000 },
  { id: '1080p', label: '1080p', priceUsd: 5, width: 1920, height: 1080, short: 1080, bitrate: 8_000_000 },
  { id: '1440p', label: '1440p', priceUsd: 10, width: 2560, height: 1440, short: 1440, bitrate: 16_000_000 },
  { id: '4k', label: '4K', priceUsd: 20, width: 3840, height: 2160, short: 2160, bitrate: 32_000_000 },
];

/** One-time price of the premium Wrapped in US dollars. */
export const WRAPPED_PRICE_USD = 3;

export function isFilmTier(value: unknown): value is FilmTier {
  return typeof value === 'string' && FILM_TIER_IDS.includes(value as FilmTier);
}

export function filmTierDef(tier: FilmTier): FilmTierDef {
  return FILM_TIERS.find((t) => t.id === tier) ?? FILM_TIERS[0];
}

/** Price label: "5 $" in German, "$5" in English. */
export function formatUsd(amount: number, lang: Lang): string {
  return lang === 'de' ? `${amount} $` : `$${amount}`;
}

/** File name base of a film export, e.g. "film-10-sekunden-am-tag-1080p". */
export function filmFileBase(title: string, tier: FilmTier): string {
  const slug = title
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return `film-${slug || 'film'}-${tier}`;
}

/** 720p is always free. Sharper tiers need a purchase for this film or the test switch. */
export function filmTierUnlocked(
  purchases: Purchases | undefined,
  challengeId: string,
  tier: FilmTier,
): boolean {
  if (tier === '720p') return true;
  if (!challengeId) return false;
  if (purchases?.testAll === true) return true;
  return purchases?.filmTiers?.[challengeId]?.includes(tier) === true;
}

export function wrappedUnlocked(purchases: Purchases | undefined, challengeId: string): boolean {
  if (!challengeId) return false;
  if (purchases?.testAll === true) return true;
  return purchases?.wrapped?.includes(challengeId) === true;
}

/**
 * Adds one film tier to the purchases. A tier is stored once, so buying the
 * same tier again changes nothing. 720p and empty challenge ids are no-ops.
 */
export function withFilmTier(
  purchases: Purchases | undefined,
  challengeId: string,
  tier: FilmTier,
): Purchases {
  const cur = purchases ?? {};
  if (tier === '720p' || !isFilmTier(tier) || !challengeId) return cur;
  const list = cur.filmTiers?.[challengeId] ?? [];
  if (list.includes(tier)) return cur;
  return {
    ...cur,
    filmTiers: { ...(cur.filmTiers ?? {}), [challengeId]: [...list, tier] },
  };
}

export function withWrappedPremium(
  purchases: Purchases | undefined,
  challengeId: string,
): Purchases {
  const cur = purchases ?? {};
  if (!challengeId) return cur;
  const list = cur.wrapped ?? [];
  if (list.includes(challengeId)) return cur;
  return { ...cur, wrapped: [...list, challengeId] };
}

/** Test switch: unlocks every extra, or turns the simulated unlock off again. */
export function withTestAll(purchases: Purchases | undefined, on: boolean): Purchases {
  const cur = purchases ?? {};
  if (on) return cur.testAll === true ? cur : { ...cur, testAll: true };
  if (cur.testAll !== true) return cur;
  const next = { ...cur };
  delete next.testAll;
  return next;
}

/** Number of bought upgrades, for the test section. */
export function purchaseCounts(purchases: Purchases | undefined): {
  films: number;
  wrapped: number;
} {
  let films = 0;
  for (const list of Object.values(purchases?.filmTiers ?? {})) films += list.length;
  return { films, wrapped: (purchases?.wrapped ?? []).length };
}

/** Drops everything that is not a valid purchase or test switch. */
export function normalizePurchases(raw: unknown): Purchases | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: Purchases = {};
  if (typeof obj.filmTiers === 'object' && obj.filmTiers !== null && !Array.isArray(obj.filmTiers)) {
    const filmTiers: Record<string, FilmTier[]> = {};
    for (const [id, value] of Object.entries(obj.filmTiers as Record<string, unknown>)) {
      if (!id || !Array.isArray(value)) continue;
      const clean: FilmTier[] = [];
      for (const item of value) {
        if (isFilmTier(item) && item !== '720p' && !clean.includes(item)) clean.push(item);
      }
      if (clean.length > 0) filmTiers[id] = clean;
    }
    if (Object.keys(filmTiers).length > 0) out.filmTiers = filmTiers;
  }
  if (Array.isArray(obj.wrapped)) {
    const ids = Array.from(
      new Set(obj.wrapped.filter((v): v is string => typeof v === 'string' && v.length > 0)),
    );
    if (ids.length > 0) out.wrapped = ids;
  }
  if (obj.testAll === true) out.testAll = true;
  return Object.keys(out).length > 0 ? out : undefined;
}
