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
const { TEMPLATES } = await import('../src/lib/templates.ts');
const { translate } = await import('../src/lib/i18n.ts');

// --- Fixtures -------------------------------------------------------------

function makeChallenge(overrides = {}) {
  return {
    id: 'c1',
    type: 'custom',
    tracking: 'sum',
    proof: 'none',
    title: { de: '10 Sekunden am Tag', en: '10 Seconds a Day' },
    rivalName: 'Alex',
    code: 'ABCDEF',
    stake: '',
    startDate: '2027-01-01',
    endDate: '2028-01-01',
    status: 'active',
    createdAt: '2027-01-01T09:00:00.000Z',
    tasks: [],
    unit: 'Tage',
    target: 365,
    higherWins: true,
    dailyClip: true,
    clipCounts: true,
    logs: [],
    ...overrides,
  };
}

const capture = (overrides = {}) =>
  clips.clipCaptureStatus({
    native: true,
    cam: 'granted',
    mic: 'granted',
    ready: true,
    mount: 'none',
    recording: false,
    ...overrides,
  });

// --- Template and start ---------------------------------------------------

test('R15 Vorlage: Film startet heute, der 1. Januar bleibt eine Option', () => {
  const tpl = TEMPLATES[0];
  assert.equal(tpl.id, 'ten-seconds');
  assert.equal(tpl.dailyClip, true);
  assert.equal(tpl.clipCounts, true);
  assert.equal(tpl.durationDays, 365);
  assert.notEqual(tpl.startJanuary1, true);
  // Without the 1 January option the new challenge starts on the given day.
  assert.equal(clips.clipStartDate(true, false, '2026-12-30'), undefined);
  assert.equal(clips.clipStartDate(true, true, '2026-12-30'), '2027-01-01');
  assert.equal(clips.clipStartDate(true, true, '2027-01-01'), '2027-01-01');
  assert.equal(clips.clipStartDate(false, true, '2026-12-30'), undefined);
  // Film challenge created on 30 December 2026 is open on the same day.
  const c = makeChallenge({ startDate: '2026-12-30', endDate: '2027-12-30' });
  assert.equal(clips.clipPlanDays(c), 365);
  assert.deepEqual(clips.clipDayState(c, 'me', '2026-12-30'), { phase: 'open', day: 1, total: 365 });
});

// --- Capture state --------------------------------------------------------

test('R15 Aufnahme-Zustand: Berechtigung fehlt, abgelehnt, Kamera fehlt, bereit, Aufnahme', () => {
  // Permissions are still loading.
  assert.equal(capture({ cam: 'unknown', mic: 'unknown', ready: false }), 'checking');
  assert.equal(capture({ cam: 'granted', mic: 'unknown', ready: false }), 'checking');
  // Permission missing: the sheet asks for it.
  assert.equal(capture({ cam: 'undetermined', mic: 'undetermined', ready: false }), 'ask');
  assert.equal(capture({ cam: 'granted', mic: 'undetermined', ready: false }), 'ask');
  assert.equal(capture({ cam: 'undetermined', mic: 'granted', ready: false }), 'ask');
  // Permission denied for camera or microphone: no recording, text plus gallery.
  assert.equal(capture({ cam: 'denied', mic: 'granted', ready: false }), 'denied');
  assert.equal(capture({ cam: 'granted', mic: 'denied', ready: false }), 'denied');
  assert.equal(capture({ cam: 'denied', mic: 'denied', ready: false }), 'denied');
  // Camera missing or failed to start after permission was granted.
  assert.equal(capture({ mount: 'unavailable', ready: false }), 'unavailable');
  // Granted camera warming up, then ready; recording wins over everything.
  assert.equal(capture({ ready: false }), 'starting');
  assert.equal(capture({}), 'ready');
  assert.equal(capture({ recording: true }), 'recording');
  assert.equal(capture({ recording: true, ready: false, cam: 'denied', mount: 'unavailable' }), 'recording');
});

test('R15 Web-Aufnahme: Kamera gesperrt, verweigert, fehlt, startklar', () => {
  const web = (overrides = {}) =>
    clips.clipCaptureStatus({
      native: false,
      cam: 'granted',
      mic: 'granted',
      ready: true,
      mount: 'none',
      recording: false,
      ...overrides,
    });
  // Before the user taps "Kamera starten".
  assert.equal(web({ cam: 'undetermined', ready: false }), 'ask');
  assert.equal(web({ cam: 'unknown', ready: false }), 'checking');
  // getUserMedia failed: blocked iframe, denied browser permission, no device.
  assert.equal(web({ cam: 'undetermined', ready: false, mount: 'blocked' }), 'blocked');
  assert.equal(web({ cam: 'undetermined', ready: false, mount: 'denied' }), 'denied');
  assert.equal(web({ cam: 'undetermined', ready: false, mount: 'unavailable' }), 'unavailable');
  assert.equal(web({ cam: 'denied', ready: false }), 'denied');
  // Live stream and recording.
  assert.equal(web({ ready: false }), 'starting');
  assert.equal(web({}), 'ready');
  assert.equal(web({ recording: true }), 'recording');
  assert.equal(web({ recording: true, mount: 'blocked', cam: 'undetermined' }), 'recording');
  // A dead stream never reports ready.
  assert.equal(web({ cam: 'granted', ready: false }), 'starting');
});

test('R15 Meldungen: jede Sperre nennt den Grund, DE und EN, kein toter Knopf', () => {
  assert.equal(clips.clipCaptureMessageKey('denied', true), 'clipCameraDenied');
  assert.equal(clips.clipCaptureMessageKey('denied', false), 'clipCameraDeniedWeb');
  assert.equal(clips.clipCaptureMessageKey('blocked', false), 'clipCameraBlocked');
  assert.equal(clips.clipCaptureMessageKey('unavailable', true), 'clipCameraUnavailable');
  assert.equal(clips.clipCaptureMessageKey('ready', true), null);
  assert.equal(clips.clipCaptureMessageKey('ask', false), null);
  assert.equal(clips.clipCaptureMessageKey('starting', true), null);
  assert.equal(clips.clipCaptureMessageKey('recording', true), null);
  for (const key of [
    'clipCameraDenied',
    'clipCameraDeniedWeb',
    'clipCameraBlocked',
    'clipCameraUnavailable',
    'clipCameraAsk',
    'clipCameraAllow',
    'clipCameraStart',
    'clipCameraChecking',
    'clipCameraStarting',
    'clipCameraRetry',
    'clipDeviceCamera',
    'clipWebHint',
    'clipRecordCta',
    'clipTodayDone',
    'clipBeforeStartCta',
    'clipBeforeStartHint',
    'clipPastToggle',
    'clipPastHide',
    'clipPastHint',
    'clipPastDay',
    'clipPastMore',
  ]) {
    const de = translate('de', key, { day: 5, total: 365, date: '28. Dez.', n: 3 });
    const en = translate('en', key, { day: 5, total: 365, date: 'Dec 28', n: 3 });
    assert.notEqual(de, key, `DE text missing for ${key}`);
    assert.notEqual(en, key, `EN text missing for ${key}`);
    assert.ok(de.length > 3 && en.length > 3);
    assert.equal(/\{(day|total|date|n)\}/.test(de), false, `placeholder left in DE ${key}`);
    assert.equal(/\{(day|total|date|n)\}/.test(en), false, `placeholder left in EN ${key}`);
  }
  assert.equal(translate('de', 'clipRecordCta'), 'Heute aufnehmen');
  assert.equal(translate('de', 'clipTodayDone'), 'Heute aufgenommen');
  assert.equal(translate('de', 'clipPastToggle'), 'Vergangene Tage nachholen');
  assert.equal(translate('de', 'clipPastDay', { day: 5, date: '28. Dez.' }), 'Tag 5 · 28. Dez.');
});

// --- Saving clips and catching up -----------------------------------------

test('R15 Clip gespeichert: heutiger Clip liegt im Tag, Ersetzen belegt den Tag nicht doppelt', () => {
  const c = makeChallenge({ startDate: '2026-12-30', endDate: '2027-12-30' });
  const today = '2026-12-30';
  // Day 1 is open and empty.
  assert.deepEqual(clips.clipDayState(c, 'me', today), { phase: 'open', day: 1, total: 365 });
  const saved = clips.withDailyClip(c, 'me', 'clip-1', `${today}T09:00:00.000Z`, today, 'log-1', undefined, today);
  const state = clips.clipDayState(saved, 'me', today);
  assert.equal(state.phase, 'open');
  assert.equal(state.todayLog?.video, 'clip-1');
  assert.equal(state.todayLog?.day, today);
  assert.equal(state.todayLog?.amount, 1);
  assert.equal(clips.clipFilmedCount(saved, 'me'), 1);
  assert.deepEqual(clips.clipGapDays(saved, 'me', today), []);
  assert.equal(clips.clipForDay(saved, 'rival', today), undefined, 'the rival day stays free');
  // Today is already occupied: a second clip replaces the first, same row.
  const replaced = clips.withDailyClip(saved, 'me', 'clip-2', `${today}T10:00:00.000Z`, today, 'log-2', undefined, today);
  assert.equal(replaced.logs.length, 1);
  assert.equal(replaced.logs[0].id, 'log-1');
  assert.equal(clips.clipDayState(replaced, 'me', today).todayLog?.video, 'clip-2');
  assert.equal(clips.clipFilmedCount(replaced, 'me'), 1);
  // Another day adds a clip; the earlier day stays saved.
  const nextDay = '2026-12-31';
  const second = clips.withDailyClip(replaced, 'me', 'clip-3', `${nextDay}T09:00:00.000Z`, nextDay, 'log-3', undefined, nextDay);
  assert.equal(clips.clipForDay(second, 'me', today)?.video, 'clip-2');
  assert.equal(clips.clipForDay(second, 'me', nextDay)?.video, 'clip-3');
  assert.equal(clips.clipFilmedCount(second, 'me'), 2);
  assert.deepEqual(clips.clipGapDays(second, 'me', nextDay), []);
});

test('R15 Vergangene Tage nachholen: Lücke füllt sich, die Auswahl zeigt die neuesten Tage', () => {
  const c = makeChallenge();
  const now = '2027-01-05';
  const one = clips.withDailyClip(c, 'me', 'clip-today', `${now}T09:00:00.000Z`, now, 'log-t');
  assert.deepEqual(clips.clipGapDays(one, 'me', now), [
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
    '2027-01-04',
  ]);
  // Catch up 2 January while today is 5 January.
  const caught = clips.withDailyClip(one, 'me', 'clip-past', `${now}T10:00:00.000Z`, '2027-01-02', 'log-p', undefined, now);
  assert.equal(clips.clipForDay(caught, 'me', '2027-01-02')?.video, 'clip-past');
  assert.equal(clips.clipForDay(caught, 'me', '2027-01-02')?.amount, 1);
  assert.deepEqual(clips.clipGapDays(caught, 'me', now), ['2027-01-01', '2027-01-03', '2027-01-04']);
  assert.equal(clips.clipFilmedCount(caught, 'me'), 2);
  assert.equal(clips.clipDayState(caught, 'me', now).todayLog?.video, 'clip-today');
  // The same past day replaces, a future or pre-start day never saves.
  const again = clips.withDailyClip(caught, 'me', 'clip-past-2', `${now}T11:00:00.000Z`, '2027-01-02', 'log-p2', undefined, now);
  assert.equal(again.logs.filter((l) => l.day === '2027-01-02').length, 1);
  assert.equal(clips.clipForDay(again, 'me', '2027-01-02')?.id, 'log-p');
  assert.equal(clips.withDailyClip(c, 'me', 'clip-f', `${now}T09:00:00.000Z`, '2027-01-06', 'log-f', undefined, now), c);
  assert.equal(clips.withDailyClip(c, 'me', 'clip-before', `${now}T09:00:00.000Z`, '2026-12-31', 'log-b', undefined, now), c);
  // Catch-up list: everything when short, oldest and newest when long.
  assert.deepEqual(clips.clipCatchupDays(['a', 'b']), ['a', 'b']);
  const many = Array.from({ length: 20 }, (_, i) => `d${String(i + 1).padStart(2, '0')}`);
  const shown = clips.clipCatchupDays(many);
  assert.equal(shown.length, 14);
  assert.equal(shown[0], 'd01');
  assert.equal(shown[13], 'd20');
  assert.equal(new Set(shown).size, 14);
});

test('R15 Vor-Start: Heute starten öffnet Tag 1 und lässt die 365 Tage unverändert', () => {
  const c = makeChallenge(); // starts 2027-01-01
  assert.equal(clips.clipDayState(c, 'me', '2026-12-30').phase, 'before');
  assert.equal(
    clips.withDailyClip(c, 'me', 'clip-early', '2026-12-30T09:00:00.000Z', '2026-12-30', 'log-e', undefined, '2026-12-30'),
    c,
    'before the start no clip is saved',
  );
  const started = clips.withClipStartToday(c, '2026-12-30');
  assert.equal(started.startDate, '2026-12-30');
  assert.equal(started.endDate, '2027-12-30');
  assert.equal(clips.clipPlanDays(started), 365);
  assert.deepEqual(clips.clipDayState(started, 'me', '2026-12-30'), { phase: 'open', day: 1, total: 365 });
  const saved = clips.withDailyClip(started, 'me', 'clip-1', '2026-12-30T09:00:00.000Z', '2026-12-30', 'log-1', undefined, '2026-12-30');
  assert.equal(clips.clipDayState(saved, 'me', '2026-12-30').todayLog?.video, 'clip-1');
  // Logs stay untouched; already started, other switches and finished films stay the same.
  const withLog = { ...c, logs: [{ id: 'v1', side: 'me', day: '2026-12-31', at: '2026-12-31T09:00:00.000Z', amount: 2 }] };
  assert.deepEqual(clips.withClipStartToday(withLog, '2026-12-30').logs, withLog.logs);
  assert.equal(clips.withClipStartToday(c, '2027-01-01'), c);
  assert.equal(clips.withClipStartToday(c, '2027-01-05'), c);
  assert.equal(clips.withClipStartToday({ ...c, dailyClip: false }, '2026-12-30').startDate, '2027-01-01');
  assert.equal(clips.withClipStartToday({ ...c, status: 'finished' }, '2026-12-30').startDate, '2027-01-01');
  assert.equal(clips.withClipStartToday(c, 'morgen'), c);
});
