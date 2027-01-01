import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Node runs TypeScript directly. These hooks add the .ts extension to local
// imports and replace native Expo modules with tiny stubs so pure logic can
// be tested without the app.
const STUB_URL =
  'data:text/javascript,' +
  encodeURIComponent(`\nexport const Platform = { OS: 'web' };\nexport class File {}\nexport const Paths = {};\nexport const DocumentPicker = {};\nexport const Sharing = {};\nexport default {};\n`);
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.[cm]?[jt]sx?$/i.test(specifier) &&
      context.parentURL?.startsWith('file:')
    ) {
      const base = dirname(fileURLToPath(context.parentURL));
      for (const ext of ['.ts', '.tsx']) {
        const candidate = resolve(base, specifier + ext);
        if (existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    if (['expo-document-picker', 'expo-file-system', 'expo-sharing', 'react-native'].includes(specifier)) {
      return { url: STUB_URL, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const clips = await import('../src/lib/clips.ts');
const purchases = await import('../src/lib/purchases.ts');
const wrapped = await import('../src/lib/wrapped.ts');
const { normalizeAppState, STATE_VERSION } = await import('../src/lib/state.ts');
const { BACKUP_VERSION, parseBackup, serializeBackup } = await import('../src/lib/backup.ts');
const { translate } = await import('../src/lib/i18n.ts');

// --- Fixtures -------------------------------------------------------------

function makeChallenge(overrides = {}) {
  return {
    id: 'c1',
    type: 'custom',
    tracking: 'sum',
    proof: 'none',
    title: { de: 'Test', en: 'Test' },
    rivalName: 'Max',
    code: 'ABCDEF',
    stake: '',
    startDate: '2027-01-01',
    endDate: '2028-01-01',
    status: 'active',
    createdAt: '2027-01-01T09:00:00.000Z',
    tasks: [],
    unit: 'km',
    dailyPoints: 100,
    higherWins: true,
    logs: [],
    ...overrides,
  };
}

function entry(id, day, amount, side = 'me', extra = {}) {
  return { id, side, day, at: `${day}T10:00:00.000Z`, amount, ...extra };
}

function clipLog(id, day, video, side = 'me', extra = {}) {
  return { id, side, clip: true, video, day, at: `${day}T10:00:00.000Z`, ...extra };
}

function makeState(challenges, extra = {}) {
  return {
    version: 12,
    lang: 'de',
    theme: 'dark',
    meName: 'Lukas',
    selectedId: challenges[0]?.id ?? null,
    challenges,
    drafts: [],
    onboardingDone: true,
    ...extra,
  };
}

// A 365-day daily clip challenge with the 1 January start.
function yearChallenge(overrides = {}) {
  return makeChallenge({
    dailyClip: true,
    endDate: '2028-01-01',
    unit: 'Tage',
    target: 365,
    ...overrides,
  });
}

// --- 1. Film quality tiers and prices --------------------------------------

test('Film-Qualitätsstufen: 720p gratis, 1080p 5 $, 1440p 10 $, 4K 20 $, kein Abo', () => {
  assert.deepEqual(
    purchases.FILM_TIERS.map((t) => [t.id, t.label, t.priceUsd, t.width, t.height, t.short]),
    [
      ['720p', '720p', 0, 1280, 720, 720],
      ['1080p', '1080p', 5, 1920, 1080, 1080],
      ['1440p', '1440p', 10, 2560, 1440, 1440],
      ['4k', '4K', 20, 3840, 2160, 2160],
    ],
  );
  assert.deepEqual(purchases.FILM_TIER_IDS, ['720p', '1080p', '1440p', '4k']);
  // Bit rate grows with the tier so a sharper file is not starved.
  for (let i = 1; i < purchases.FILM_TIERS.length; i++) {
    assert.ok(purchases.FILM_TIERS[i].bitrate > purchases.FILM_TIERS[i - 1].bitrate);
  }
  assert.equal(purchases.isFilmTier('720p'), true);
  assert.equal(purchases.isFilmTier('4k'), true);
  assert.equal(purchases.isFilmTier('8k'), false);
  assert.equal(purchases.isFilmTier(undefined), false);
  assert.equal(purchases.isFilmTier(''), false);
  assert.equal(purchases.filmTierDef('4k').priceUsd, 20);
  // Unknown tiers fall back to the free tier, never to a paid one.
  assert.equal(purchases.filmTierDef('bogus').id, '720p');
  assert.equal(purchases.WRAPPED_PRICE_USD, 3);
});

test('Preise: deutsche und englische Schreibweise, Dateiname pro Stufe', () => {
  assert.equal(purchases.formatUsd(0, 'de'), '0 $');
  assert.equal(purchases.formatUsd(0, 'en'), '$0');
  assert.equal(purchases.formatUsd(5, 'de'), '5 $');
  assert.equal(purchases.formatUsd(5, 'en'), '$5');
  assert.equal(purchases.formatUsd(10, 'de'), '10 $');
  assert.equal(purchases.formatUsd(20, 'en'), '$20');
  assert.equal(purchases.formatUsd(3, 'de'), '3 $');
  assert.equal(purchases.formatUsd(3, 'en'), '$3');
  assert.equal(purchases.filmFileBase('10 Sekunden am Tag', '720p'), 'film-10-sekunden-am-tag-720p');
  assert.equal(purchases.filmFileBase('10 Sekunden am Tag', '1080p'), 'film-10-sekunden-am-tag-1080p');
  assert.equal(purchases.filmFileBase('Größe & Übung', '4k'), 'film-groesse-uebung-4k');
  assert.equal(purchases.filmFileBase('', '1440p'), 'film-film-1440p');
});

// --- 2. Purchase state ------------------------------------------------------

test('Kaufzustand: 720p immer frei, höhere Stufen einmalig pro Film', () => {
  // Without any purchase data 720p works, even without a challenge id.
  assert.equal(purchases.filmTierUnlocked(undefined, 'c1', '720p'), true);
  assert.equal(purchases.filmTierUnlocked(undefined, '', '720p'), true);
  assert.equal(purchases.filmTierUnlocked(undefined, 'c1', '1080p'), false);
  assert.equal(purchases.filmTierUnlocked({}, 'c1', '4k'), false);
  assert.equal(purchases.filmTierUnlocked(undefined, '', '1080p'), false);

  // Buying 1080p unlocks exactly that tier for exactly that film.
  let p = purchases.withFilmTier(undefined, 'film-a', '1080p');
  assert.equal(purchases.filmTierUnlocked(p, 'film-a', '1080p'), true);
  assert.equal(purchases.filmTierUnlocked(p, 'film-a', '1440p'), false);
  assert.equal(purchases.filmTierUnlocked(p, 'film-b', '1080p'), false);
  assert.deepEqual(p, { filmTiers: { 'film-a': ['1080p'] } });

  // Buying the same tier again changes nothing; another tier is added.
  const again = purchases.withFilmTier(p, 'film-a', '1080p');
  assert.equal(again, p);
  p = purchases.withFilmTier(p, 'film-a', '4k');
  assert.deepEqual(p.filmTiers['film-a'], ['1080p', '4k']);
  p = purchases.withFilmTier(p, 'film-b', '1440p');
  assert.deepEqual(p.filmTiers['film-b'], ['1440p']);

  // 720p is free and never stored. Empty ids are rejected.
  assert.deepEqual(purchases.withFilmTier(p, 'film-a', '720p'), p);
  assert.equal(purchases.withFilmTier(undefined, 'film-a', '720p').filmTiers, undefined);
  assert.equal(purchases.withFilmTier(undefined, '', '1080p').filmTiers, undefined);

  // Wrapped premium: once per challenge, other challenges stay locked.
  let w = purchases.withWrappedPremium(undefined, 'c1');
  assert.deepEqual(w, { wrapped: ['c1'] });
  assert.equal(purchases.withWrappedPremium(w, 'c1'), w);
  assert.equal(purchases.wrappedUnlocked(w, 'c1'), true);
  assert.equal(purchases.wrappedUnlocked(w, 'c2'), false);
  assert.equal(purchases.wrappedUnlocked(undefined, 'c1'), false);
  w = purchases.withWrappedPremium(w, 'c2');
  assert.deepEqual(w.wrapped, ['c1', 'c2']);

  assert.deepEqual(purchases.purchaseCounts(undefined), { films: 0, wrapped: 0 });
  assert.deepEqual(purchases.purchaseCounts(purchases.withWrappedPremium(p, 'c1')), {
    films: 3,
    wrapped: 1,
  });
});

test('Kaufzustand: Testschalter schaltet alles frei und lässt sich zurücknehmen', () => {
  const base = purchases.withFilmTier(purchases.withWrappedPremium(undefined, 'c1'), 'c1', '1080p');
  assert.equal(purchases.filmTierUnlocked(base, 'c1', '1080p'), true);
  assert.equal(purchases.filmTierUnlocked(base, 'c1', '4k'), false);

  const all = purchases.withTestAll(base, true);
  assert.equal(all.testAll, true);
  assert.equal(purchases.filmTierUnlocked(all, 'c1', '4k'), true);
  assert.equal(purchases.filmTierUnlocked(all, 'other', '1440p'), true);
  assert.equal(purchases.wrappedUnlocked(all, 'any'), true);
  assert.equal(purchases.withTestAll(all, true), all);

  // Turning the test switch off keeps real purchases and locks the rest again.
  const off = purchases.withTestAll(all, false);
  assert.equal(off.testAll, undefined);
  assert.equal(purchases.filmTierUnlocked(off, 'c1', '1080p'), true);
  assert.equal(purchases.filmTierUnlocked(off, 'c1', '4k'), false);
  assert.equal(purchases.wrappedUnlocked(off, 'c1'), true);
  assert.equal(purchases.wrappedUnlocked(off, 'other'), false);
  assert.equal(purchases.withTestAll(off, false), off);
});

test('Kaufzustand: Normalisierung wirft Ungültiges weg und überlebt Backup', () => {
  assert.equal(purchases.normalizePurchases(undefined), undefined);
  assert.equal(purchases.normalizePurchases(null), undefined);
  assert.equal(purchases.normalizePurchases([]), undefined);
  assert.equal(purchases.normalizePurchases('x'), undefined);
  assert.equal(purchases.normalizePurchases({}), undefined);
  assert.equal(purchases.normalizePurchases({ testAll: false, wrapped: [], filmTiers: {} }), undefined);

  const clean = purchases.normalizePurchases({
    filmTiers: {
      c1: ['720p', '4k', '4k', '8k', 5, '1080p'],
      c2: ['720p'],
      c3: 'nope',
      '': ['1080p'],
    },
    wrapped: ['c1', 'c1', '', 7, 'c2'],
    testAll: 'yes',
  });
  assert.deepEqual(clean, {
    filmTiers: { c1: ['4k', '1080p'] },
    wrapped: ['c1', 'c2'],
  });
  assert.deepEqual(purchases.normalizePurchases({ testAll: true }), { testAll: true });

  // State: purchases and wrapped looks survive normalize and backup.
  const c = makeChallenge();
  const state = normalizeAppState(
    makeState([c], {
      purchases: {
        filmTiers: { c1: ['1080p', '720p', 'bogus'] },
        wrapped: ['c1'],
        testAll: true,
      },
      wrappedLooks: {
        c1: { photos: ['a', 'b', 'c', 'd', '', 3], color: 'ocean' },
        c2: { color: 'neon' },
      },
    }),
  );
  assert.ok(state);
  assert.equal(STATE_VERSION, 12);
  assert.deepEqual(state.purchases, {
    filmTiers: { c1: ['1080p'] },
    wrapped: ['c1'],
    testAll: true,
  });
  assert.deepEqual(state.wrappedLooks, { c1: { photos: ['a', 'b', 'c'], color: 'ocean' } });

  const parsed = parseBackup(serializeBackup(state));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.summary.schemaVersion, 12);
  assert.equal(BACKUP_VERSION, 12);
  assert.deepEqual(parsed.state.purchases, state.purchases);
  assert.deepEqual(parsed.state.wrappedLooks, state.wrappedLooks);

  // Older state without the fields stays valid and gets no empty purchase object.
  const old = normalizeAppState(makeState([c], { version: 11 }));
  assert.ok(old);
  assert.equal(old.version, 12);
  assert.equal(old.purchases, undefined);
  assert.equal(old.wrappedLooks, undefined);
});

// --- 3. Source resolution ---------------------------------------------------

test('Quellauflösung: kurze Seite zählt, Hochrechnung wird erkannt', () => {
  assert.equal(clips.clipSize(1920, 1080).width, 1920);
  assert.deepEqual(clips.clipSize(1280.4, 720.6), { width: 1280, height: 721 });
  assert.equal(clips.clipSize(0, 720), undefined);
  assert.equal(clips.clipSize(1280, -720), undefined);
  assert.equal(clips.clipSize(Number.NaN, 720), undefined);
  assert.equal(clips.clipSize(1280, Number.POSITIVE_INFINITY), undefined);
  assert.equal(clips.clipSize(20000, 1080), undefined);
  assert.equal(clips.clipSize('1920', 1080), undefined);
  assert.equal(clips.clipSize(undefined, undefined), undefined);

  // Portrait clips count by their short side (the width).
  assert.equal(clips.clipShortSide({ clipWidth: 1920, clipHeight: 1080 }), 1080);
  assert.equal(clips.clipShortSide({ clipWidth: 1080, clipHeight: 1920 }), 1080);
  assert.equal(clips.clipShortSide({ clipWidth: 720, clipHeight: 1280 }), 720);
  assert.equal(clips.clipShortSide({}), undefined);
  assert.equal(clips.clipShortSide({ clipWidth: 720 }), undefined);

  const film = [
    { log: clipLog('a', '2027-01-01', 'idb:a', 'me', { clipWidth: 1280, clipHeight: 720 }) },
    { log: clipLog('b', '2027-01-02', 'idb:b', 'me', { clipWidth: 1920, clipHeight: 1080 }) },
    { log: clipLog('c', '2027-01-03', 'idb:c', 'me', { clipWidth: 3840, clipHeight: 2160 }) },
    { log: clipLog('d', '2027-01-04', 'idb:d', 'me') },
  ];
  assert.deepEqual(clips.filmUpscaleInfo(film, '720p'), {
    total: 4,
    known: 3,
    below: 0,
    lowest: 720,
    highest: 2160,
  });
  assert.deepEqual(clips.filmUpscaleInfo(film, '1080p'), {
    total: 4,
    known: 3,
    below: 1,
    lowest: 720,
    highest: 2160,
  });
  assert.deepEqual(clips.filmUpscaleInfo(film, '1440p'), {
    total: 4,
    known: 3,
    below: 2,
    lowest: 720,
    highest: 2160,
  });
  // A 4K clip is not below 4K; the 720p and 1080p clips are.
  assert.deepEqual(clips.filmUpscaleInfo(film, '4k'), {
    total: 4,
    known: 3,
    below: 2,
    lowest: 720,
    highest: 2160,
  });
  // Clips without a known size never claim an upscale.
  assert.deepEqual(clips.filmUpscaleInfo([{ log: clipLog('d', '2027-01-04', 'idb:d') }], '4k'), {
    total: 1,
    known: 0,
    below: 0,
    lowest: null,
    highest: null,
  });
  assert.deepEqual(clips.filmUpscaleInfo([], '4k'), {
    total: 0,
    known: 0,
    below: 0,
    lowest: null,
    highest: null,
  });
});

test('Tagesclip speichert die Auflösung und ersetzt sie beim selben Tag', () => {
  const c = yearChallenge();
  const first = clips.withDailyClip(
    c,
    'me',
    'idb:a',
    '2027-01-02T10:00:00.000Z',
    '2027-01-02',
    'l1',
    { width: 1280.4, height: 720.6 },
  );
  assert.equal(first.logs.length, 1);
  assert.equal(first.logs[0].clipWidth, 1280);
  assert.equal(first.logs[0].clipHeight, 721);
  assert.equal(clips.clipShortSide(first.logs[0]), 721);

  // A new clip on the same day replaces the size and keeps the row id.
  const second = clips.withDailyClip(
    first,
    'me',
    'idb:b',
    '2027-01-02T11:00:00.000Z',
    '2027-01-02',
    'l2',
    { width: 1080, height: 1920 },
  );
  assert.equal(second.logs.length, 1);
  assert.equal(second.logs[0].id, 'l1');
  assert.equal(second.logs[0].video, 'idb:b');
  assert.equal(second.logs[0].clipWidth, 1080);
  assert.equal(second.logs[0].clipHeight, 1920);

  // Replacing with an unknown size drops the old size instead of keeping it.
  const third = clips.withDailyClip(
    second,
    'me',
    'idb:c',
    '2027-01-02T12:00:00.000Z',
    '2027-01-02',
    'l3',
  );
  assert.equal(third.logs[0].clipWidth, undefined);
  assert.equal(third.logs[0].clipHeight, undefined);

  // A new day without a size stores no size fields.
  const next = clips.withDailyClip(
    third,
    'me',
    'idb:d',
    '2027-01-03T10:00:00.000Z',
    '2027-01-03',
    'l4',
    { width: 0, height: 0 },
  );
  assert.equal(next.logs.length, 2);
  assert.equal('clipWidth' in next.logs[1], false);
  assert.equal('clipHeight' in next.logs[1], false);

  // State normalization keeps valid sizes only.
  const state = normalizeAppState(
    makeState([
      yearChallenge({
        logs: [
          clipLog('ok', '2027-01-02', 'idb:a', 'me', { clipWidth: 1920, clipHeight: 1080 }),
          clipLog('half', '2027-01-03', 'idb:b', 'me', { clipWidth: 1920 }),
          clipLog('bad', '2027-01-04', 'idb:c', 'me', { clipWidth: -1, clipHeight: 1080 }),
        ],
      }),
    ]),
  );
  assert.ok(state);
  const logs = state.challenges[0].logs;
  assert.equal(logs[0].clipWidth, 1920);
  assert.equal(logs[0].clipHeight, 1080);
  assert.equal('clipWidth' in logs[1], false);
  assert.equal('clipHeight' in logs[1], false);
  assert.equal('clipWidth' in logs[2], false);
  assert.equal('clipHeight' in logs[2], false);
});

// --- 4. Wrapped numbers -----------------------------------------------------

test('Wrapped: Wert-Tracker zählt Tage, Serie, Zahl des Jahres und Meilenstein', () => {
  const c = makeChallenge({
    endDate: '2027-01-11',
    target: 100,
    logs: [
      entry('m1', '2027-01-01', 30),
      entry('m2', '2027-01-02', 40),
      entry('m3', '2027-01-03', 30),
      entry('m4', '2027-01-05', 20),
      entry('r1', '2027-01-02', 500, 'rival'),
    ],
  });
  const s = wrapped.wrappedStats(c, '2027-01-06');
  assert.equal(s.achievedDays, 4);
  assert.equal(s.totalDays, 10);
  assert.equal(s.bestStreak, 3);
  assert.equal(s.number, 120);
  assert.equal(s.bestDay, 40);
  assert.equal(s.target, 100);
  assert.equal(s.targetReached, true);
  assert.equal(s.entries, 4);
  assert.equal(s.firstDay, '2027-01-01');
  assert.equal(s.firstIsClip, false);
  assert.equal(s.clips, null);
  assert.equal(s.clipTotal, null);
  assert.equal(s.tasksDone, null);
  assert.equal(s.milestone, 'target');
  assert.equal(s.milestoneValue, 120);
  assert.equal(s.year, 2027);

  // Without a reached target the best day is the milestone.
  const best = makeChallenge({
    tracking: 'best',
    endDate: '2027-01-11',
    target: 50,
    logs: [
      entry('m1', '2027-01-01', 8),
      entry('m2', '2027-01-02', 12),
      entry('m3', '2027-01-03', 9),
      entry('m4', '2027-01-03', 11),
      entry('r1', '2027-01-02', 60, 'rival'),
    ],
  });
  const sb = wrapped.wrappedStats(best, '2027-01-04');
  assert.equal(sb.achievedDays, 3);
  assert.equal(sb.bestStreak, 3);
  // A best tracker counts the single best entry, not the sum.
  assert.equal(sb.number, 12);
  assert.equal(sb.bestDay, 12);
  assert.equal(sb.targetReached, false);
  assert.equal(sb.milestone, 'best');
  assert.equal(sb.milestoneValue, 12);

  // Nothing logged yet: all zeros, no milestone, calm fallback.
  const empty = wrapped.wrappedStats(makeChallenge({ endDate: '2027-01-11' }), '2027-01-06');
  assert.equal(empty.achievedDays, 0);
  assert.equal(empty.bestStreak, 0);
  assert.equal(empty.number, 0);
  assert.equal(empty.entries, 0);
  assert.equal(empty.firstDay, null);
  assert.equal(empty.milestone, 'none');
  assert.equal(empty.milestoneValue, 0);
});

test('Wrapped: Straf-, Bestwert- und Checklisten-Challenges funktionieren', () => {
  // Penalty: days without a logged penalty count; a penalty is no "best day".
  const penalty = makeChallenge({
    type: 'penalty',
    endDate: '2027-01-11',
    startDate: '2027-01-01',
    logs: [entry('p1', '2027-01-02', 1)],
  });
  const sp = wrapped.wrappedStats(penalty, '2027-01-04');
  assert.equal(sp.achievedDays, 3);
  // 1 January and 3 to 4 January are two separate runs; the longer one wins.
  assert.equal(sp.bestStreak, 2);
  assert.equal(sp.bestDay, 1);
  assert.equal(sp.firstDay, '2027-01-02');
  // A penalty amount never becomes "best day", so the streak is the milestone.
  assert.equal(sp.milestone, 'streak');
  assert.equal(sp.milestoneValue, 2);
  assert.equal(sp.entries, 1);

  // Lower-is-better best tracker: the lowest entry of the day counts.
  const lower = makeChallenge({
    tracking: 'best',
    type: 'custom',
    higherWins: false,
    endDate: '2027-01-11',
    target: 0,
    logs: [entry('l1', '2027-01-01', 20), entry('l2', '2027-01-01', 15), entry('l3', '2027-01-02', 18)],
  });
  const sl = wrapped.wrappedStats(lower, '2027-01-03');
  assert.equal(sl.bestDay, 15);
  assert.equal(sl.achievedDays, 2);
  assert.equal(sl.bestStreak, 2);
  assert.equal(sl.targetReached, false);

  // Checklist: all tasks ticked on one day; the count of ticked tasks decides.
  const checklist = makeChallenge({
    tracking: 'checklist',
    endDate: '2027-01-11',
    tasks: [
      { id: 't1', title: 'Lesen' },
      { id: 't2', title: 'Schreiben' },
    ],
    logs: [
      { id: 'k1', side: 'me', day: '2027-01-01', at: '2027-01-01T10:00:00.000Z', taskIds: ['t1', 't2'] },
      { id: 'k2', side: 'me', day: '2027-01-02', at: '2027-01-02T10:00:00.000Z', taskIds: ['t1'] },
      { id: 'k3', side: 'me', day: '2027-01-03', at: '2027-01-03T10:00:00.000Z', taskIds: ['t1'] },
    ],
  });
  const sc = wrapped.wrappedStats(checklist, '2027-01-04');
  // Both tasks were ticked at least once: all tasks done.
  assert.equal(sc.tasksDone, 2);
  assert.equal(sc.tasksTotal, 2);
  assert.equal(sc.achievedDays, 3);
  assert.equal(sc.bestStreak, 3);
  assert.equal(sc.bestDay, 2);
  assert.equal(sc.milestone, 'target');
  assert.equal(sc.milestoneValue, 2);
});

test('Wrapped: Film-Challenge zählt Clips, mit und ohne Clip-Zähler', () => {
  // Clips recorded through the regular clip logic carry amount 1 when the
  // clip counter is on.
  let film = yearChallenge({ clipCounts: true });
  let n = 0;
  for (const day of ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-05']) {
    n += 1;
    film = clips.withDailyClip(film, 'me', `idb:${n}`, `${day}T10:00:00.000Z`, day, `k${n}`);
  }
  film = { ...film, logs: [...film.logs, clipLog('kr', '2027-01-01', 'idb:r', 'rival')] };
  const logs = film.logs;
  // With the clip counter on, every clip counts as one day.
  const counted = wrapped.wrappedStats(film, '2027-01-06');
  assert.equal(counted.clips, 4);
  assert.equal(counted.clipTotal, 365);
  assert.equal(counted.totalDays, 365);
  assert.equal(counted.achievedDays, 4);
  assert.equal(counted.bestStreak, 3);
  assert.equal(counted.number, 4);
  assert.equal(counted.entries, 4);
  assert.equal(counted.firstDay, '2027-01-01');
  assert.equal(counted.firstIsClip, true);
  assert.equal(counted.milestone, 'streak');
  assert.equal(counted.milestoneValue, 3);

  // Clips still appear in the review when the tracker hook is off.
  const uncounted = wrapped.wrappedStats(yearChallenge({ logs }), '2027-01-06');
  assert.equal(uncounted.clips, 4);
  assert.equal(uncounted.clipTotal, 365);
  assert.equal(uncounted.achievedDays, 0);
  assert.equal(uncounted.bestStreak, 0);
  assert.equal(uncounted.number, 0);
  assert.equal(uncounted.entries, 0);
  assert.equal(uncounted.firstDay, '2027-01-01');
  assert.equal(uncounted.firstIsClip, true);
  assert.equal(uncounted.milestone, 'start');

  // No clips yet: clip count is zero, never null, on a film challenge.
  const none = wrapped.wrappedStats(yearChallenge(), '2027-01-06');
  assert.equal(none.clips, 0);
  assert.equal(none.clipTotal, 365);
  assert.equal(none.firstDay, null);
  assert.equal(none.milestone, 'none');

  // A normal challenge has no clip card.
  const plain = wrapped.wrappedStats(makeChallenge({ endDate: '2027-01-11' }), '2027-01-06');
  assert.equal(plain.clips, null);
  assert.equal(plain.clipTotal, null);
});

test('Wrapped: verfügbar für laufende und beendete, nicht für künftige Challenges', () => {
  const today = '2027-01-01';
  assert.equal(wrapped.wrappedAvailable(makeChallenge({ startDate: '2027-01-02' }), today), false);
  assert.equal(wrapped.wrappedAvailable(makeChallenge({ startDate: '2027-01-01' }), today), true);
  assert.equal(wrapped.wrappedAvailable(makeChallenge({ startDate: '2026-12-01' }), today), true);
  // Finished challenges have a review even when their dates look odd.
  assert.equal(
    wrapped.wrappedAvailable(makeChallenge({ startDate: '2027-02-01', status: 'finished' }), today),
    true,
  );
});

test('Wrapped: eigene Farben und Fotos werden begrenzt und bereinigt', () => {
  assert.equal(wrapped.WRAPPED_PALETTES.length, 5);
  assert.equal(wrapped.DEFAULT_WRAPPED_COLOR, 'lime');
  assert.equal(wrapped.WRAPPED_MAX_PHOTOS, 3);
  assert.equal(wrapped.wrappedPaletteOf(undefined).id, 'lime');
  assert.equal(wrapped.wrappedPaletteOf('neon').id, 'lime');
  assert.equal(wrapped.wrappedPaletteOf('ocean').id, 'ocean');
  // Every palette has an accent different from its muted text color.
  for (const p of wrapped.WRAPPED_PALETTES) assert.notEqual(p.accent, p.muted);

  assert.equal(wrapped.normalizeWrappedLooks(undefined), undefined);
  assert.equal(wrapped.normalizeWrappedLooks([]), undefined);
  assert.equal(wrapped.normalizeWrappedLooks({}), undefined);
  assert.equal(wrapped.normalizeWrappedLooks({ c1: {} }), undefined);
  assert.equal(wrapped.normalizeWrappedLooks({ c1: 'x' }), undefined);
  assert.deepEqual(
    wrapped.normalizeWrappedLooks({
      c1: { photos: ['a', 'b', 'c', 'd'], color: 'violet' },
      c2: { photos: ['', 4, null] },
      c3: { color: 'neon' },
      '': { color: 'gold' },
    }),
    { c1: { photos: ['a', 'b', 'c'], color: 'violet' } },
  );
});

// --- 5. Copy ----------------------------------------------------------------

test('Hinweis vor dem Film-Start steht wörtlich und ruhig in DE und EN', () => {
  assert.equal(
    translate('de', 'filmPriceNotice'),
    'Am Ende des Jahres ist der Film in 720p gratis. Schärfere Versionen sind ein einmaliges Upgrade.',
  );
  assert.equal(
    translate('en', 'filmPriceNotice'),
    'At the end of the year the film is free in 720p. Sharper versions are a one-time upgrade.',
  );
  assert.equal(translate('de', 'filmTierBuy', { tier: '1080p', price: '5 $' }), '1080p für 5 $ freischalten');
  assert.equal(translate('en', 'filmTierBuy', { tier: '4K', price: '$20' }), 'Unlock 4K for $20');
  assert.equal(translate('de', 'filmTierDownload', { tier: '720p' }), 'In 720p herunterladen');
  assert.equal(translate('de', 'paywallBuy', { price: '10 $' }), 'Kauf simulieren · 10 $');
  assert.equal(translate('en', 'paywallBuy', { price: '$3' }), 'Simulate purchase · $3');
  const upscaleDe = translate('de', 'filmExportUpscale', { tier: '4K', source: '720p' });
  assert.match(upscaleDe, /hochgerechnet/);
  assert.match(upscaleDe, /nicht schärfer/);
  assert.match(upscaleDe, /720p/);
  assert.match(translate('en', 'filmExportUpscale', { tier: '4K', source: '720p' }), /upscaled/);
  assert.match(translate('de', 'paywallDemoNote'), /simuliert/);
  assert.match(translate('de', 'wrappedPremiumBadge', { price: '3 $' }), /3 \$ einmalig/);
  assert.equal(translate('de', 'wrappedNumberLabel'), 'Deine Zahl des Jahres');
  assert.equal(translate('de', 'wrappedAchievedLabel'), 'Geschaffte Tage');
  assert.equal(translate('de', 'wrappedMilestoneLabel'), 'Größter Meilenstein');
  assert.equal(translate('de', 'wrappedClipsLabel'), 'Clips im Film');
  assert.equal(translate('de', 'testAllToggle'), 'Alles freigeschaltet');
  // Honest notes for missing clips, long films and unavailable offers.
  assert.match(translate('de', 'filmExportSkipped', { n: 2 }), /2 Clips konnten nicht gelesen werden/);
  assert.match(translate('en', 'filmExportSkipped', { n: 2 }), /2 clips could not be read/);
  assert.match(translate('de', 'filmExportHint'), /Arbeitsspeicher/);
  assert.match(translate('en', 'filmExportHint'), /memory/);
  assert.equal(translate('de', 'paywallUnavailableTitle'), 'Dieses Angebot gibt es nicht');
  assert.equal(translate('en', 'paywallUnavailableTitle'), 'This offer does not exist');
});

// --- 6. Wrapped texts -------------------------------------------------------

test('Wrapped-Texte: Einheiten, Einzahl bei Tagen, Meilensteine und Kartenfolge', () => {
  const tDe = (key, vars) => translate('de', key, vars);
  const tEn = (key, vars) => translate('en', key, vars);
  const sum = makeChallenge({ unit: 'km' });
  const days = yearChallenge({ target: 365 });

  // Amounts
  assert.equal(wrapped.wrappedAmount(sum, 120, tDe, 'de'), '120 km');
  assert.equal(wrapped.wrappedAmount(sum, 1234.5, tDe, 'de'), '1.234,5 km');
  assert.equal(wrapped.wrappedAmount(sum, 1234.5, tEn, 'en'), '1,234.5 km');
  // Day units read "1 Tag" / "1 day" in the singular.
  assert.equal(wrapped.wrappedAmount(days, 1, tDe, 'de'), '1 Tag');
  assert.equal(wrapped.wrappedAmount(days, 1, tEn, 'en'), '1 day');
  assert.equal(wrapped.wrappedAmount(days, 4, tDe, 'de'), '4 Tage');
  assert.equal(wrapped.wrappedAmount(yearChallenge({ unit: 'days' }), 1, tEn, 'en'), '1 day');
  assert.equal(wrapped.wrappedAmount(makeChallenge({ unit: '' }), 7, tDe, 'de'), '7');
  assert.equal(
    wrapped.wrappedAmount(makeChallenge({ type: 'points', tracking: 'sum' }), 100, tDe, 'de'),
    '100 Punkte',
  );
  assert.equal(
    wrapped.wrappedAmount(makeChallenge({ type: 'points', tracking: 'sum' }), 100, tEn, 'en'),
    '100 Points',
  );
  assert.equal(wrapped.wrappedAmount(makeChallenge({ tracking: 'checklist' }), 2, tDe, 'de'), '2 Aufgaben');
  assert.equal(wrapped.wrappedAmount(makeChallenge({ tracking: 'checklist' }), 2, tEn, 'en'), '2 tasks');

  // Milestones
  const st = (o) => ({ milestone: 'none', milestoneValue: 0, firstDay: null, firstIsClip: false, ...o });
  assert.equal(
    wrapped.wrappedMilestoneText(sum, st({ milestone: 'target', milestoneValue: 120 }), tDe, 'de'),
    'Ziel erreicht: 120 km',
  );
  assert.equal(
    wrapped.wrappedMilestoneText(sum, st({ milestone: 'target', milestoneValue: 120 }), tEn, 'en'),
    'Goal reached: 120 km',
  );
  assert.equal(
    wrapped.wrappedMilestoneText(
      makeChallenge({ tracking: 'checklist' }),
      st({ milestone: 'target', milestoneValue: 2 }),
      tDe,
      'de',
    ),
    'Alle Aufgaben geschafft',
  );
  assert.equal(
    wrapped.wrappedMilestoneText(sum, st({ milestone: 'best', milestoneValue: 40 }), tDe, 'de'),
    'Bester Tag: 40 km',
  );
  assert.equal(
    wrapped.wrappedMilestoneText(sum, st({ milestone: 'streak', milestoneValue: 3 }), tDe, 'de'),
    'Serie von 3 Tagen',
  );
  assert.equal(
    wrapped.wrappedMilestoneText(sum, st({ milestone: 'start', firstDay: '2027-01-01' }), tDe, 'de'),
    'Erster Eintrag am 1. Jan.',
  );
  assert.equal(
    wrapped.wrappedMilestoneText(
      sum,
      st({ milestone: 'start', firstDay: '2027-01-01', firstIsClip: true }),
      tDe,
      'de',
    ),
    'Erster Clip am 1. Jan.',
  );
  assert.equal(wrapped.wrappedMilestoneText(sum, st({ milestone: 'none' }), tDe, 'de'), 'Noch offen');
  assert.equal(wrapped.wrappedMilestoneText(sum, st({ milestone: 'none' }), tEn, 'en'), 'Still open');
  // A start milestone without a day never shows an empty date.
  assert.equal(
    wrapped.wrappedMilestoneText(sum, st({ milestone: 'start', firstDay: null }), tDe, 'de'),
    'Noch offen',
  );

  // Premium deck order: six cards, film challenges get the clip card before the closing.
  const plainKinds = ['cover', 'days', 'streak', 'milestone', 'number', 'closing'];
  assert.deepEqual(wrapped.wrappedCardKinds({ clips: null }), plainKinds);
  assert.deepEqual(wrapped.wrappedCardKinds({ clips: 0 }), [
    'cover',
    'days',
    'streak',
    'milestone',
    'number',
    'clips',
    'closing',
  ]);
  assert.deepEqual(wrapped.wrappedCardKinds({ clips: 12 }), [
    'cover',
    'days',
    'streak',
    'milestone',
    'number',
    'clips',
    'closing',
  ]);
  // The sample film gets the clip card text in its Wrapped.
  const filmStats = wrapped.wrappedStats(yearChallenge({ clipCounts: true }), '2027-01-06');
  assert.equal(wrapped.wrappedCardKinds(filmStats).includes('clips'), true);
  assert.equal(wrapped.wrappedCardKinds(wrapped.wrappedStats(sum, '2027-01-06')).includes('clips'), false);
});
