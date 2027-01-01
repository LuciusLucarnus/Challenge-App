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
const scoring = await import('../src/lib/scoring.ts');
const tracking = await import('../src/lib/tracking.ts');
const series = await import('../src/lib/series.ts');
const { ownEntryDays } = await import('../src/lib/trackerHistory.ts');
const { buildWeeklyReport, weekRangeOf } = await import('../src/lib/weeklyReport.ts');
const { TEMPLATES, TEMPLATE_CATEGORIES } = await import('../src/lib/templates.ts');
const { normalizeAppState, STATE_VERSION } = await import('../src/lib/state.ts');
const {
  BACKUP_VERSION,
  backupSummary,
  mergeBackupState,
  parseBackup,
  serializeBackup,
} = await import('../src/lib/backup.ts');
const { countdownLabel, translate } = await import('../src/lib/i18n.ts');
const { dueReminderChallenges } = await import('../src/lib/reminderTime.ts');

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

function clipLog(id, day, video, side = 'me', extra = {}) {
  return { id, side, clip: true, video, day, at: `${day}T10:00:00.000Z`, ...extra };
}

function makeState(challenges, extra = {}) {
  return {
    version: 11,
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

// --- 10 second limit ------------------------------------------------------

test('10-Sekunden-Grenze: genau 10 s erlaubt, mehr nicht, Dauer 0 oder unlesbar abgelehnt', () => {
  assert.equal(clips.CLIP_MAX_SECONDS, 10);
  assert.equal(clips.CLIP_MAX_MS, 10000);
  assert.equal(clips.clipDurationVerdict(1), 'ok');
  assert.equal(clips.clipDurationVerdict(9000), 'ok');
  assert.equal(clips.clipDurationVerdict(10000), 'ok');
  assert.equal(clips.clipDurationVerdict(10001), 'too-long');
  assert.equal(clips.clipDurationVerdict(60000), 'too-long');
  assert.equal(clips.clipDurationVerdict(0), 'unknown');
  assert.equal(clips.clipDurationVerdict(-5), 'unknown');
  assert.equal(clips.clipDurationVerdict(Number.NaN), 'unknown');
  assert.equal(clips.clipDurationVerdict(Number.POSITIVE_INFINITY), 'unknown');
  assert.equal(clips.clipDurationVerdict(null), 'unknown');
  assert.equal(clips.clipDurationVerdict(undefined), 'unknown');
});

// --- Template -------------------------------------------------------------

test('Vorlage „10 Sekunden am Tag“: 365 Tage, täglicher Clip, startet heute', () => {
  const tpl = TEMPLATES[0];
  assert.equal(tpl.id, 'ten-seconds');
  assert.equal(tpl.category, 'film');
  assert.equal(tpl.name.de, '10 Sekunden am Tag');
  assert.equal(tpl.name.en, '10 seconds a day');
  assert.equal(tpl.subtitle.de, 'Dein Jahr als Film');
  assert.equal(tpl.subtitle.en, 'Your year as a film');
  assert.equal(tpl.title.de, '10 Sekunden am Tag');
  assert.equal(tpl.durationDays, 365);
  assert.equal(tpl.dailyClip, true);
  assert.equal(tpl.clipCounts, true);
  // Round 15: no fixed 1 January start, so the first clip is recordable today.
  assert.notEqual(tpl.startJanuary1, true);
  assert.equal(tpl.proof, 'none');
  assert.equal(tpl.tracking, 'sum');
  assert.equal(tpl.target, '365');
  assert.equal(tpl.unit.de, 'Tage');
  assert.equal(tpl.unit.en, 'days');
  // The description names both sources: the challenge and everyday life.
  assert.match(tpl.desc.de, /Challenge/);
  assert.match(tpl.desc.de, /Alltag/);
  assert.match(tpl.desc.en, /challenge/i);
  assert.match(tpl.desc.en, /everyday life/i);

  // Catalog: 28 templates in seven areas, film comes first.
  assert.equal(TEMPLATES.length, 28);
  assert.equal(TEMPLATE_CATEGORIES.length, 7);
  assert.equal(TEMPLATE_CATEGORIES[0].id, 'film');
  assert.equal(TEMPLATE_CATEGORIES[0].labelKey, 'tplCatFilm');
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, 28);
  assert.equal(translate('de', 'tplProofClip'), 'Täglich 10 Sekunden Video');
  assert.match(translate('de', 'templatesSub'), /28 fertige Startvorlagen aus sieben Bereichen/);
  assert.match(translate('en', 'templatesSub'), /28 ready-made starter templates in seven areas/);
  // Only the daily clip template counts clips as tracker entries.
  for (const other of TEMPLATES.slice(1)) {
    assert.notEqual(other.dailyClip, true, `${other.id} must not use daily clips`);
  }
});

test('Start am 1. Januar: nächster 1. Januar ab heute, heute zählt', () => {
  assert.equal(clips.nextJanuaryFirst('2026-12-29'), '2027-01-01');
  assert.equal(clips.nextJanuaryFirst('2026-12-31'), '2027-01-01');
  assert.equal(clips.nextJanuaryFirst('2027-01-01'), '2027-01-01');
  assert.equal(clips.nextJanuaryFirst('2027-01-02'), '2028-01-01');
  assert.equal(clips.nextJanuaryFirst('2027-12-31'), '2028-01-01');
});

test('Zukünftiger Start: Countdown zeigt den Start und keine Resttage', () => {
  const c = makeChallenge({ startDate: '2027-01-01', endDate: '2028-01-01' });
  const t = (key, vars) => translate('de', key, vars);
  const te = (key, vars) => translate('en', key, vars);
  assert.deepEqual(scoring.countdownOf(c, '2026-12-29'), { kind: 'upcoming', days: 3 });
  assert.equal(countdownLabel(c, t, '2026-12-29'), 'Start in 3 Tagen');
  assert.equal(countdownLabel(c, te, '2026-12-29'), 'Starts in 3 days');
  const c2 = makeChallenge({ startDate: '2027-01-01', endDate: '2028-01-01' });
  assert.deepEqual(scoring.countdownOf(c2, '2026-12-31'), { kind: 'upcoming', days: 1 });
  assert.equal(countdownLabel(c2, t, '2026-12-31'), 'Start morgen');
  assert.equal(countdownLabel(c2, te, '2026-12-31'), 'Starts tomorrow');
  // On the start day the normal countdown applies.
  const cd = scoring.countdownOf(c, '2027-01-01');
  assert.equal(cd.kind, 'days');
  assert.equal(countdownLabel(c, t, '2027-01-01'), 'Noch 365 Tage');
});

// --- One clip per calendar day -------------------------------------------

test('Tageslogik: ein Clip pro Tag, gleicher Tag ersetzt und behält die Zeile', () => {
  const base = yearChallenge();
  const first = clips.withDailyClip(base, 'me', 'idb:clip-a', '2027-01-05T08:00:00.000Z', '2027-01-05', 'log-1');
  assert.notEqual(first, base);
  assert.equal(base.logs.length, 0, 'input challenge stays untouched');
  assert.equal(first.logs.length, 1);
  assert.deepEqual(first.logs[0], {
    id: 'log-1',
    side: 'me',
    clip: true,
    video: 'idb:clip-a',
    day: '2027-01-05',
    at: '2027-01-05T08:00:00.000Z',
  });
  // Clips are extra proof for normal challenges: no tracker amount.
  assert.equal(first.logs[0].amount, undefined);

  // Same calendar day: replace, keep the row id, no second clip.
  const replaced = clips.withDailyClip(first, 'me', 'idb:clip-b', '2027-01-05T20:00:00.000Z', '2027-01-05', 'log-new');
  assert.equal(replaced.logs.length, 1);
  assert.equal(replaced.logs[0].id, 'log-1');
  assert.equal(replaced.logs[0].video, 'idb:clip-b');
  assert.equal(replaced.logs[0].at, '2027-01-05T20:00:00.000Z');
  assert.equal(clips.clipForDay(replaced, 'me', '2027-01-05')?.video, 'idb:clip-b');

  // Another day adds a clip. The day before stays done.
  const second = clips.withDailyClip(replaced, 'me', 'idb:clip-c', '2027-01-07T09:00:00.000Z', '2027-01-07', 'log-2');
  assert.equal(second.logs.length, 2);
  assert.equal(clips.clipForDay(second, 'me', '2027-01-05')?.video, 'idb:clip-b');
  assert.equal(clips.clipForDay(second, 'me', '2027-01-07')?.video, 'idb:clip-c');
  assert.deepEqual(clips.clipLogsOf(second, 'me').map((l) => l.day), ['2027-01-05', '2027-01-07']);

  // The rival has a separate clip on the same day.
  const rival = clips.withDailyClip(second, 'rival', 'idb:clip-r', '2027-01-07T10:00:00.000Z', '2027-01-07', 'log-3');
  assert.equal(rival.logs.length, 3);
  assert.equal(clips.clipForDay(rival, 'me', '2027-01-07')?.video, 'idb:clip-c');
  assert.equal(clips.clipForDay(rival, 'rival', '2027-01-07')?.video, 'idb:clip-r');
});

test('Tageslogik: verpasste Tage lassen sich nachholen, Zukunft und Zeit vor dem Start nicht', () => {
  const c = yearChallenge();
  // Before the start: nothing is saved, even for the start day itself.
  assert.equal(
    clips.withDailyClip(c, 'me', 'idb:x', '2026-12-31T10:00:00.000Z', '2026-12-31', 'log-1'),
    c,
  );
  // A clip for today is saved; earlier missed days stay open for catch-up.
  const todayOnly = clips.withDailyClip(c, 'me', 'idb:today', '2027-01-10T10:00:00.000Z', '2027-01-10', 'log-1');
  assert.equal(clips.clipForDay(todayOnly, 'me', '2027-01-10')?.video, 'idb:today');
  assert.equal(clips.clipForDay(todayOnly, 'me', '2027-01-08'), undefined);
  assert.deepEqual(clips.clipGapDays(todayOnly, 'me', '2027-01-10'), [
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
    '2027-01-04',
    '2027-01-05',
    '2027-01-06',
    '2027-01-07',
    '2027-01-08',
    '2027-01-09',
  ]);
  // A missed past day can be made up when the real day (`now`) is known.
  const caughtUp = clips.withDailyClip(
    todayOnly,
    'me',
    'idb:past',
    '2027-01-10T11:00:00.000Z',
    '2027-01-08',
    'log-past',
    undefined,
    '2027-01-10',
  );
  assert.equal(clips.clipForDay(caughtUp, 'me', '2027-01-08')?.video, 'idb:past');
  assert.equal(clips.clipGapDays(caughtUp, 'me', '2027-01-10').includes('2027-01-08'), false);
  assert.equal(clips.clipFilmedCount(caughtUp, 'me'), 2);
  assert.equal(clips.clipDayState(caughtUp, 'me', '2027-01-10').todayLog?.video, 'idb:today');
  // A day after the real day is refused.
  assert.equal(
    clips.withDailyClip(todayOnly, 'me', 'idb:future', '2027-01-10T11:00:00.000Z', '2027-01-11', 'log-f', undefined, '2027-01-10'),
    todayOnly,
  );
  // After the last day (day 366) no clip is accepted.
  const lastDay = clips.withDailyClip(c, 'me', 'idb:last', '2027-12-31T10:00:00.000Z', '2027-12-31', 'log-last');
  assert.equal(clips.clipDayNumber(c, '2027-12-31'), 365);
  assert.equal(
    clips.withDailyClip(lastDay, 'me', 'idb:late', '2028-01-01T10:00:00.000Z', '2028-01-01', 'log-late'),
    lastDay,
  );
  assert.equal(clips.clipDayState(lastDay, 'me', '2028-01-01').phase, 'complete');
});

test('Tageslogik: Schalter aus, unbekannter Spieler und beendete Challenge speichern nichts', () => {
  const plain = makeChallenge({ endDate: '2027-01-31' });
  assert.equal(clips.withDailyClip(plain, 'me', 'idb:a', '2027-01-05T10:00:00.000Z', '2027-01-05', 'log-1'), plain);
  assert.equal(clips.withDailyClip(yearChallenge(), 'p-1', 'idb:a', '2027-01-05T10:00:00.000Z', '2027-01-05', 'log-1').logs.length, 0);
  const finished = yearChallenge({ status: 'finished' });
  assert.equal(clips.withDailyClip(finished, 'me', 'idb:a', '2027-01-05T10:00:00.000Z', '2027-01-05', 'log-1'), finished);
  // Empty video and invalid calendar day are rejected too.
  const c = yearChallenge();
  assert.equal(clips.withDailyClip(c, 'me', '', '2027-01-05T10:00:00.000Z', '2027-01-05', 'log-1'), c);
  assert.equal(clips.withDailyClip(c, 'me', 'idb:a', '2027-01-05T10:00:00.000Z', 'morgen', 'log-1'), c);
});

test('Tageslogik: vorhandene Einträge desselben Tages bleiben beim Clip erhalten', () => {
  const valueLog = { id: 'v1', side: 'me', day: '2027-01-05', at: '2027-01-05T07:00:00.000Z', amount: 5 };
  const checklist = makeChallenge({
    tracking: 'checklist',
    dailyClip: true,
    tasks: [{ id: 't1', title: { de: 'Laufen', en: 'Run' } }],
    logs: [{ id: 'k1', side: 'me', day: '2027-01-05', at: '2027-01-05T07:00:00.000Z', taskIds: ['t1'] }, valueLog],
  });
  const withClip = clips.withDailyClip(checklist, 'me', 'idb:clip', '2027-01-05T18:00:00.000Z', '2027-01-05', 'log-clip');
  assert.equal(withClip.logs.length, 3);
  assert.deepEqual(withClip.logs.find((l) => l.id === 'k1')?.taskIds, ['t1']);
  assert.equal(withClip.logs.find((l) => l.id === 'v1')?.amount, 5);
  // Replacing the clip again only touches the clip row.
  const again = clips.withDailyClip(withClip, 'me', 'idb:clip2', '2027-01-05T19:00:00.000Z', '2027-01-05', 'log-x');
  assert.equal(again.logs.length, 3);
  assert.equal(again.logs.filter((l) => l.clip).length, 1);
});

test('Tageslogik: Vorlage zählt jeden Clip als einen Tag, Ersetzen zählt nicht doppelt', () => {
  const tpl = TEMPLATES[0];
  const c = yearChallenge({ dailyClip: tpl.dailyClip, clipCounts: tpl.clipCounts, target: 365 });
  const day1 = clips.withDailyClip(c, 'me', 'idb:a', '2027-01-01T09:00:00.000Z', '2027-01-01', 'log-1');
  const day2 = clips.withDailyClip(day1, 'me', 'idb:b', '2027-01-02T09:00:00.000Z', '2027-01-02', 'log-2');
  assert.equal(day1.logs[0].amount, 1);
  const replaced = clips.withDailyClip(day2, 'me', 'idb:b2', '2027-01-02T21:00:00.000Z', '2027-01-02', 'log-3');
  assert.equal(replaced.logs.length, 2);
  assert.equal(replaced.logs.every((l) => l.amount === 1), true);
  assert.equal(clips.usesClipTracker(replaced), true);
  assert.equal(scoring.computeStanding(replaced).totals.me, 2);
  assert.equal(scoring.streakOf(replaced, 'me', '2027-01-02'), 2);
  assert.deepEqual(series.buildChallengeSeries(replaced, 'me', '2027-01-02').days, ['2027-01-01', '2027-01-02']);
  // The clip template has no manual value sheet: clips are the entries.
  assert.equal(tracking.usesValueSheet(replaced), false);
});

// --- Gaps and film --------------------------------------------------------

test('Lücken: nur vergangene Tage ohne Clip, heute bleibt offen', () => {
  const c = yearChallenge();
  const a = clips.withDailyClip(c, 'me', 'idb:a', '2027-01-01T09:00:00.000Z', '2027-01-01', 'log-1');
  const b = clips.withDailyClip(a, 'me', 'idb:b', '2027-01-04T09:00:00.000Z', '2027-01-04', 'log-2');
  assert.deepEqual(clips.clipGapDays(b, 'me', '2027-01-01'), []);
  assert.deepEqual(clips.clipGapDays(b, 'me', '2027-01-02'), []);
  assert.deepEqual(clips.clipGapDays(b, 'me', '2027-01-04'), ['2027-01-02', '2027-01-03']);
  assert.deepEqual(clips.clipGapDays(b, 'me', '2027-01-06'), ['2027-01-02', '2027-01-03', '2027-01-05']);
  assert.equal(clips.clipFilmedCount(b, 'me'), 2);
  assert.deepEqual(
    clips.clipDayState(b, 'me', '2027-01-06'),
    { phase: 'open', day: 6, total: 365 },
  );
  assert.equal(clips.clipDayState(b, 'me', '2027-01-04').todayLog?.video, 'idb:b');
  assert.deepEqual(clips.clipDayState(b, 'me', '2026-12-31'), {
    phase: 'before',
    total: 365,
    daysUntil: 1,
    startsOn: '2027-01-01',
  });
  // Start day is day 1 and the 365th day is 31 December.
  assert.equal(clips.clipDayNumber(c, '2027-01-01'), 1);
  assert.equal(clips.clipDayNumber(c, '2027-02-06'), 37);
  assert.equal(clips.clipDayNumber(c, '2027-12-31'), 365);
  assert.equal(clips.clipPlanDays(c), 365);
});

test('Jahresfilm: Clips in Datumsreihenfolge, Lücken ruhig übersprungen', () => {
  const c = yearChallenge();
  // Logs arrive out of order; invalid rows stay out of the film.
  const logs = [
    clipLog('l3', '2027-01-06', 'idb:c'),
    clipLog('l0', '2026-12-31', 'idb:before'),
    clipLog('l1', '2027-01-01', 'idb:a'),
    { id: 'l2', side: 'me', clip: true, day: '2027-01-04', at: '2027-01-04T10:00:00.000Z' },
    clipLog('l2b', '2027-01-04', 'idb:b'),
    clipLog('l4', '2028-01-01', 'idb:after', 'me'),
    clipLog('lr', '2027-01-02', 'idb:rival', 'rival'),
  ];
  const film = clips.clipFilmEntries({ ...c, logs }, 'me');
  assert.deepEqual(film.map((e) => e.day), ['2027-01-01', '2027-01-04', '2027-01-06']);
  assert.deepEqual(film.map((e) => e.dayNumber), [1, 4, 6]);
  assert.deepEqual(film.map((e) => e.video), ['idb:a', 'idb:b', 'idb:c']);
  // Gaps: before the first clip inside the plan, between clips.
  assert.equal(clips.filmGapBefore(c, null, '2027-01-01'), 0);
  assert.equal(clips.filmGapBefore(c, null, '2027-01-05'), 4);
  assert.equal(clips.filmGapBefore(c, '2027-01-01', '2027-01-04'), 2);
  assert.equal(clips.filmGapBefore(c, '2027-01-04', '2027-01-06'), 1);
  assert.equal(clips.filmGapBefore(c, '2027-01-06', '2027-01-07'), 0);
  assert.equal(clips.clipFilmedCount({ ...c, logs }, 'me'), 3);
  // Every clip row of the player (also outside the plan) is listed once per day;
  // the later row wins for display.
  assert.equal(clips.clipLogsOf({ ...c, logs }, 'me').length, 5);
  assert.equal(clips.clipLogsOf({ ...c, logs }, 'me').find((l) => l.day === '2027-01-04')?.video, 'idb:b');
  // Share text is a plain summary; no merged video is created on a server.
  assert.equal(
    clips.filmShareMessage({ title: '10 Sekunden am Tag', filmed: 3, total: 365, lang: 'de' }),
    'Mein Jahr als Film: 10 Sekunden am Tag. 3 von 365 Tagen gefilmt.',
  );
  assert.equal(
    clips.filmShareMessage({ title: '10 Seconds a Day', filmed: 3, total: 365, lang: 'en' }),
    'My year as a film: 10 Seconds a Day. 3 of 365 days filmed.',
  );
});

// --- Challenges without the switch stay unchanged ------------------------

test('Ohne Haken: Einträge, Serien, Punkte und Wochenbericht bleiben wie vorher', () => {
  const logs = [
    { id: 'v1', side: 'me', day: '2027-01-01', at: '2027-01-01T09:00:00.000Z', amount: 5 },
    { id: 'v2', side: 'me', day: '2027-01-02', at: '2027-01-02T09:00:00.000Z', amount: 5 },
    clipLog('c1', '2027-01-03', 'idb:clip'),
  ];
  const c = makeChallenge({ logs, endDate: '2027-01-31' });
  // A clip row never replaces a real entry of the day in points views.
  const withValue = {
    ...c,
    logs: [...logs, { id: 'v3', side: 'me', day: '2027-01-03', at: '2027-01-03T08:00:00.000Z', amount: 7 }],
  };
  assert.equal(scoring.logsForDay(withValue, '2027-01-03').me?.amount, 7);
  assert.equal(scoring.logsForDay(c, '2027-01-03').me, undefined);
  // Clip-only days do not extend streaks, series, stats or weekly entries.
  // On 3 January the run of 1 and 2 January is still alive; a day later it is over.
  assert.equal(scoring.streakOf(c, 'me', '2027-01-03'), 2);
  assert.equal(scoring.streakOf(c, 'me', '2027-01-04'), 0);
  assert.equal(scoring.bestStreakOf(c, 'me'), 2);
  assert.deepEqual(series.buildChallengeSeries(c, 'me', '2027-01-03').days, ['2027-01-01', '2027-01-02']);
  assert.deepEqual(ownEntryDays(c, 'me'), ['2027-01-01', '2027-01-02']);
  const week = buildWeeklyReport([c], weekRangeOf('2027-01-03'), '2027-01-03');
  assert.equal(week.entries, 2);
  assert.equal(week.achievedDays, 2);
  assert.equal(scoring.profileStats([c], '2027-01-03').entries, 2);
  // A checklist challenge does not reach its day through a clip alone.
  const checklist = makeChallenge({
    tracking: 'checklist',
    dailyClip: true,
    tasks: [{ id: 't1', title: { de: 'Laufen', en: 'Run' } }],
    logs: [clipLog('c1', '2027-01-03', 'idb:clip')],
    endDate: '2027-01-31',
  });
  assert.deepEqual(series.buildChallengeSeries(checklist, 'me', '2027-01-03').days, []);
  assert.equal(scoring.logsForDay(checklist, '2027-01-03').me, undefined);
  // In a penalty challenge a clip neither creates nor hides a missed day.
  const penalty = makeChallenge({
    type: 'penalty',
    dailyClip: true,
    penaltyPerMiss: 5,
    logs: [clipLog('c1', '2027-01-02', 'idb:clip')],
    endDate: '2027-01-31',
  });
  const pSeries = series.buildChallengeSeries(penalty, 'me', '2027-01-02');
  assert.deepEqual(pSeries.days, ['2027-01-01', '2027-01-02']);
  // Value sheet still works for an own challenge with the switch.
  assert.equal(tracking.usesValueSheet(makeChallenge({ dailyClip: true })), true);
  assert.equal(clips.usesClipTracker(makeChallenge({ dailyClip: true })), false);
  // And the daily clip write path refuses a challenge without the switch.
  assert.equal(
    clips.withDailyClip(c, 'me', 'idb:x', '2027-01-03T10:00:00.000Z', '2027-01-03', 'log-1'),
    c,
  );
});

test('Haken und Tracker: clipCounts bleibt sauber, Clip-Tage zählen nur im Zähler', () => {
  const base = yearChallenge({
    clipCounts: true,
    logs: [
      clipLog('c1', '2027-01-05', 'idb:a', 'me', { amount: 1 }),
      clipLog('c2', '2027-01-06', 'idb:b', 'me', { amount: 1 }),
      clipLog('c3', '2027-01-07', 'idb:c', 'me', { amount: 1 }),
    ],
  });
  assert.equal(clips.usesClipTracker(base), true);
  assert.equal(scoring.computeStanding(base).totals.me, 3);
  assert.equal(scoring.profileStats([base], '2027-01-08').entries, 3);
  // Hook off keeps the template flag; clips stop counting while it is off.
  const off = clips.withDailyClipSwitch(base, false);
  assert.equal(off.dailyClip, undefined);
  assert.equal(off.clipCounts, true);
  assert.equal(clips.usesClipTracker(off), false);
  assert.equal(scoring.computeStanding(off).totals.me, 0);
  assert.equal(scoring.profileStats([off], '2027-01-08').entries, 0);
  // Switching the hook on again restores the template.
  const on = clips.withDailyClipSwitch(off, true);
  assert.equal(on.clipCounts, true);
  assert.equal(clips.usesClipTracker(on), true);
  assert.equal(scoring.computeStanding(on).totals.me, 3);
  assert.equal(clips.withDailyClipSwitch(base, true), base);
  assert.equal(clips.withDailyClipSwitch(off, false), off);
  // Leaving the sum tracker drops clipCounts; stored clip rows never count as
  // best value or counter entry afterwards.
  const best = tracking.withTrackingKind(on, 'best');
  assert.equal(best.clipCounts, undefined);
  assert.equal(clips.usesClipTracker(best), false);
  assert.equal(scoring.computeStanding(best).totals.me, 0);
  const back = tracking.withTrackingKind(best, 'sum');
  assert.equal(back.clipCounts, undefined);
  assert.equal(clips.usesClipTracker(back), false);
  assert.equal(scoring.computeStanding(back).totals.me, 0);
  // A real value entry still counts after the tracker change.
  const withValue = {
    ...best,
    logs: [...best.logs, { id: 'v1', side: 'me', day: '2027-01-08', at: '2027-01-08T09:00:00.000Z', amount: 4 }],
  };
  assert.equal(scoring.computeStanding(withValue).totals.me, 4);
  // A checklist tracker never reaches its day through clips.
  const stale = { ...on, tracking: 'checklist', tasks: [{ id: 't1', title: { de: 'Laufen', en: 'Run' } }] };
  assert.equal(clips.usesClipTracker(stale), false);
  assert.equal(scoring.computeStanding(stale).totals.me, 0);
  // Same tracker keeps the same challenge.
  assert.equal(tracking.withTrackingKind(base, 'sum'), base);
  // profileStats ignores extra clips outside the template.
  const custom = makeChallenge({
    dailyClip: true,
    endDate: '2027-01-31',
    logs: [clipLog('x1', '2027-01-05', 'idb:a')],
  });
  assert.equal(scoring.profileStats([custom], '2027-01-08').entries, 0);
});

test('Film: Clip folgt auf Clip, nach dem letzten Clip endet der Film', () => {
  assert.equal(clips.nextFilmIndex(0, 3), 1);
  assert.equal(clips.nextFilmIndex(1, 3), 2);
  assert.equal(clips.nextFilmIndex(2, 3), null);
  assert.equal(clips.nextFilmIndex(0, 1), null);
  assert.equal(clips.nextFilmIndex(1, 2), null);
});

test('Erinnerungen: Vorlage vor dem Start bekommt noch keinen täglichen Hinweis', () => {
  const upcoming = { id: 'a', status: 'active', reminderEnabled: true, startDate: '2027-01-01' };
  const running = { id: 'b', status: 'active', reminderEnabled: true, startDate: '2026-12-01' };
  const muted = { id: 'c', status: 'active', reminderEnabled: false, startDate: '2026-12-01' };
  const done = { id: 'd', status: 'finished', reminderEnabled: true, startDate: '2026-01-01' };
  assert.deepEqual(
    dueReminderChallenges([upcoming, running, muted, done], '2026-12-29').map((c) => c.id),
    ['b'],
  );
  // On 1 January the template starts and reminds like any other challenge.
  assert.deepEqual(
    dueReminderChallenges([upcoming, running], '2027-01-01').map((c) => c.id),
    ['a', 'b'],
  );
});

// --- State and backup -----------------------------------------------------

test('Migration: Stand ohne Clip-Felder bleibt gültig, Schema ist Version 12', () => {
  assert.equal(STATE_VERSION, 12);
  assert.equal(BACKUP_VERSION, 12);
  const raw = makeState([makeChallenge({ endDate: '2027-12-31' })], { version: 10 });
  const normalized = normalizeAppState(raw);
  assert.ok(normalized);
  assert.equal(normalized.version, 12);
  assert.equal(normalized.challenges[0].dailyClip, undefined);
  assert.equal(normalized.challenges[0].clipCounts, undefined);
  assert.deepEqual(normalized.challenges[0].logs, []);
  // clipCounts survives while the hook is off (sum tracker) but never on a
  // tracker that does not add up.
  const dormant = normalizeAppState(makeState([makeChallenge({ clipCounts: true })]));
  assert.ok(dormant);
  assert.equal(dormant.challenges[0].clipCounts, true);
  assert.equal(clips.usesClipTracker(dormant.challenges[0]), false);
  const noSum = normalizeAppState(makeState([makeChallenge({ tracking: 'best', clipCounts: true })]));
  assert.ok(noSum);
  assert.equal(noSum.challenges[0].clipCounts, undefined);
  // A clip log in an older file fails safe: only the flag is read when true.
  const withLog = normalizeAppState(
    makeState([makeChallenge({ dailyClip: true, logs: [clipLog('l1', '2027-01-05', 'idb:a'), { id: 'l2', side: 'me', day: '2027-01-06', at: '2027-01-06T10:00:00.000Z', clip: 'yes' }] })]),
  );
  assert.ok(withLog);
  assert.equal(withLog.challenges[0].dailyClip, true);
  assert.equal(withLog.challenges[0].logs[0].clip, true);
  assert.equal(withLog.challenges[0].logs[1].clip, undefined);
});

test('Backup: Clips überstehen Export und Import, Zusammenfassung zählt sie', () => {
  const c = yearChallenge({
    clipCounts: true,
    logs: [clipLog('l1', '2027-01-05', 'idb:a'), clipLog('l2', '2027-01-06', 'idb:b')],
  });
  const state = normalizeAppState(makeState([c]));
  assert.ok(state);
  assert.equal(backupSummary(state).clips, 2);
  assert.equal(backupSummary(state).entries, 2);
  const parsed = parseBackup(serializeBackup(state));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.summary.schemaVersion, 12);
  assert.equal(parsed.summary.clips, 2);
  assert.equal(parsed.state.version, 12);
  assert.equal(parsed.state.challenges[0].dailyClip, true);
  assert.equal(parsed.state.challenges[0].clipCounts, true);
  assert.equal(parsed.state.challenges[0].logs[0].clip, true);
  assert.equal(parsed.state.challenges[0].logs[0].video, 'idb:a');

  // Older backups without clip fields still load.
  const old = JSON.stringify({
    app: 'duell',
    kind: 'duell-backup',
    version: 10,
    state: makeState([makeChallenge({ endDate: '2027-12-31' })], { version: 10 }),
  });
  const parsedOld = parseBackup(old);
  assert.equal(parsedOld.ok, true);
  assert.equal(parsedOld.summary.schemaVersion, 10);
  assert.equal(parsedOld.summary.clips, 0);
  assert.equal(parsedOld.state.version, 12);
  // Newer backups are refused.
  assert.deepEqual(
    parseBackup(JSON.stringify({ app: 'duell', kind: 'duell-backup', version: 13, state })).ok,
    false,
  );
});

test('Backup zusammenführen: ein Clip pro Tag, lokaler Clip gewinnt', () => {
  const local = normalizeAppState(
    makeState([
      yearChallenge({
        logs: [clipLog('local-clip', '2027-01-05', 'idb:local')],
      }),
    ]),
  );
  const incoming = normalizeAppState(
    makeState(
      [
        yearChallenge({
          logs: [
            clipLog('backup-clip-same-day', '2027-01-05', 'idb:backup'),
            clipLog('backup-clip-next-day', '2027-01-06', 'idb:backup2'),
            { id: 'backup-value', side: 'rival', day: '2027-01-06', at: '2027-01-06T09:00:00.000Z', amount: 3 },
          ],
        }),
        makeChallenge({
          id: 'c2',
          dailyClip: true,
          startDate: '2027-02-01',
          endDate: '2028-02-01',
          logs: [clipLog('c2-clip', '2027-02-01', 'idb:c2')],
        }),
      ],
      { selectedId: 'c2' },
    ),
  );
  assert.ok(local && incoming);
  const merged = mergeBackupState(local, incoming);
  assert.equal(merged.ok, true);
  const c1 = merged.state.challenges.find((c) => c.id === 'c1');
  assert.ok(c1);
  const clipsOfDay = c1.logs.filter((l) => l.clip && l.day === '2027-01-05');
  assert.equal(clipsOfDay.length, 1, 'still one clip per day');
  assert.equal(clipsOfDay[0].id, 'local-clip');
  assert.equal(clipsOfDay[0].video, 'idb:local');
  assert.equal(c1.logs.some((l) => l.id === 'backup-clip-same-day'), false);
  assert.equal(c1.logs.some((l) => l.id === 'backup-clip-next-day'), true);
  assert.equal(c1.logs.some((l) => l.id === 'backup-value'), true);
  assert.equal(merged.addedChallenges, 1);
  assert.equal(merged.addedEntries, 3);
  assert.equal(backupSummary(local).clips, 1);
  assert.equal(backupSummary(merged.state).clips, 3);
  const c2 = merged.state.challenges.find((c) => c.id === 'c2');
  assert.equal(c2?.logs[0].clip, true);
  assert.equal(c2?.dailyClip, true);
  // Merging the same backup again adds nothing.
  const again = mergeBackupState(merged.state, incoming);
  assert.equal(again.ok, true);
  assert.equal(again.addedEntries, 0);
  assert.equal(again.addedChallenges, 0);
  assert.equal(backupSummary(again.state).clips, 3);
});
