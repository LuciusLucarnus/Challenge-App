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

const esc = await import('../src/lib/escalation.ts');
const { TEMPLATES } = await import('../src/lib/templates.ts');
const { translate } = await import('../src/lib/i18n.ts');
const { normalizeAppState, STATE_VERSION } = await import('../src/lib/state.ts');
const players = await import('../src/lib/players.ts');
const { isoAt } = await import('../src/lib/date.ts');
const { buildH2H } = await import('../src/lib/headToHead.ts');

const CONFIG_STEP = { start: 10, kind: 'step', step: 10, cap: 500 };
const CONFIG_DOUBLE = { start: 10, kind: 'double', cap: 500 };
const CONFIG_FIXED = { start: 5, kind: 'fixed' };

function makeChallenge(overrides = {}) {
  return {
    id: 'esc1',
    type: 'custom',
    tracking: 'sum',
    proof: 'optional',
    title: { de: 'Seilspringen steigern', en: 'Jump rope escalation' },
    rivalName: 'Alex',
    code: 'ABCDEF',
    stake: '',
    startDate: '2027-01-01',
    endDate: '2027-01-31',
    status: 'active',
    createdAt: '2027-01-01T09:00:00.000Z',
    tasks: [],
    unit: 'Wdh.',
    higherWins: true,
    escalation: { ...CONFIG_STEP },
    logs: [],
    ...overrides,
  };
}

let logN = 0;
function log(side, day, amount, extra = {}) {
  return { id: `l${++logN}`, side, day, at: `${day}T10:00:00.000Z`, amount, ...extra };
}

test('R16 Vorlage: Steigerungs-Challenge mit Sport, Einheit, Start, Steigerung und Obergrenze', () => {
  const tpl = TEMPLATES.find((x) => x.id === 'escalation');
  assert.ok(tpl);
  assert.equal(tpl.category, 'fitness');
  assert.equal(tpl.proof, 'optional');
  assert.equal(tpl.tracking, 'sum');
  assert.equal(tpl.durationDays, 30);
  assert.equal(tpl.dailyClip, undefined);
  assert.equal(tpl.escalation.start, 10);
  assert.equal(tpl.escalation.kind, 'step');
  assert.equal(tpl.escalation.step, 10);
  assert.equal(tpl.escalation.cap, 500);
  assert.equal(tpl.escalation.sport.de, 'Seilspringen');
  assert.equal(tpl.escalation.sport.en, 'Jump rope');
  assert.equal(tpl.unit.de, 'Wdh.');
  assert.match(tpl.desc.de, /nicht am Stück/);
  assert.match(tpl.desc.de, /zuerst einen Tag auslässt/);
  assert.equal(TEMPLATES.length, 28);
  assert.match(translate('de', 'templatesSub'), /28 fertige Startvorlagen/);
  assert.match(translate('en', 'templatesSub'), /28 ready-made/);
});

test('R16 Tagesziele: fest, +X, verdoppeln, Obergrenze und Rundung', () => {
  assert.equal(esc.escalationGoal(CONFIG_FIXED, 1), 5);
  assert.equal(esc.escalationGoal(CONFIG_FIXED, 30), 5);

  assert.equal(esc.escalationGoal(CONFIG_STEP, 1), 10);
  assert.equal(esc.escalationGoal(CONFIG_STEP, 2), 20);
  assert.equal(esc.escalationGoal(CONFIG_STEP, 30), 300);
  assert.equal(esc.escalationGoal({ start: 1, kind: 'step', step: 2.5 }, 3), 6);
  assert.equal(esc.escalationGoal(CONFIG_STEP, 0), 10);

  assert.equal(esc.escalationGoal(CONFIG_DOUBLE, 1), 10);
  assert.equal(esc.escalationGoal(CONFIG_DOUBLE, 2), 20);
  assert.equal(esc.escalationGoal(CONFIG_DOUBLE, 6), 320);
  assert.equal(esc.escalationGoal(CONFIG_DOUBLE, 7), 500);
  assert.equal(esc.escalationGoal(CONFIG_DOUBLE, 30), 500);
  // Without a cap, doubling stops at the guard instead of running into Infinity.
  assert.equal(esc.escalationGoal({ start: 10, kind: 'double' }, 30), esc.MAX_ESCALATION_GOAL);
  assert.equal(esc.escalationGoal({ start: 10, kind: 'double' }, 27), 671088640);

  const plan = esc.escalationPlan(CONFIG_STEP, 30);
  assert.equal(plan.length, 30);
  assert.equal(plan[0], 10);
  assert.equal(plan[29], 300);
  assert.equal(esc.escalationGoal(esc.normalizeEscalation(CONFIG_DOUBLE), 8), 500);
  // Values that round to zero are rejected, so no goal can silently be 0.
  assert.equal(esc.normalizeEscalation({ start: 0.001, kind: 'fixed' }), undefined);
  assert.equal(esc.normalizeEscalation({ start: 0.001, kind: 'step', step: 10 }), undefined);
  assert.equal(esc.normalizeEscalation({ start: 10, kind: 'step', step: 0.001 }), undefined);
  assert.deepEqual(esc.normalizeEscalation({ start: 10, kind: 'double', cap: 9.994 }), {
    start: 10,
    kind: 'double',
  });
});

test('R16 Tagesziel erreicht: Menge zählt über den Tag verteilt', () => {
  const c = makeChallenge({
    logs: [
      log('me', '2027-01-01', 4),
      log('me', '2027-01-01', 6),
      log('me', '2027-01-01', 100, { clip: true }),
      log('rival', '2027-01-01', 9),
    ],
  });
  assert.equal(esc.escalationGoalOn(c, '2027-01-01'), 10);
  assert.equal(esc.escalationAmountOn(c, 'me', '2027-01-01'), 10);
  assert.equal(esc.escalationDayDone(c, 'me', '2027-01-01'), true);
  assert.equal(esc.escalationDayDone(c, 'rival', '2027-01-01'), false);
  assert.equal(esc.escalationGoalOn(c, '2027-01-02'), 20);

  const today = esc.escalationToday(c, 'me', '2027-01-01');
  assert.equal(today.before, false);
  assert.equal(today.after, false);
  assert.equal(today.day, 1);
  assert.equal(today.days, 30);
  assert.equal(today.goal, 10);
  assert.equal(today.amount, 10);
  assert.equal(today.done, true);
  assert.equal(esc.escalationToday(c, 'me', '2026-12-31').before, true);
  assert.equal(esc.escalationToday(c, 'me', '2027-01-31').after, true);
  assert.equal(esc.escalationDays(c), 30);
});

test('R16 Aussetzen: verpasster Tag zählt, heute noch nicht, Teilmenge ist nicht genug', () => {
  const c = makeChallenge({
    logs: [
      log('me', '2027-01-01', 10),
      log('me', '2027-01-02', 12),
      log('me', '2027-01-02', 8),
      log('rival', '2027-01-01', 10),
      log('rival', '2027-01-02', 19),
    ],
  });
  const today = '2027-01-03';
  assert.deepEqual(esc.escalationMissedDays(c, 'me', today), []);
  assert.deepEqual(esc.escalationMissedDays(c, 'rival', today), ['2027-01-02']);
  // Today is still open: me is still in, the rival is out since day 2.
  assert.equal(esc.escalationIn(c, 'me', today), true);
  assert.equal(esc.escalationIn(c, 'rival', today), false);

  const outcome = esc.escalationOutcome(c, today);
  assert.equal(outcome.solo, false);
  assert.deepEqual(outcome.out, ['rival']);
  assert.deepEqual(outcome.firstOut, ['rival']);
  assert.equal(outcome.firstOutDay, '2027-01-02');
  assert.equal(outcome.firstOutDayNumber, 2);
  assert.equal(outcome.decided, true);
  assert.equal(outcome.winner, 'me');
  assert.equal(outcome.failed, false);
  assert.equal(esc.escalationIn(c, 'rival', '2027-01-04'), false);
});

test('R16 Kopf-an-Kopf: Ausgeschiedene, andere laufen weiter, Gleichstand am selben Tag', () => {
  let c = makeChallenge({
    rivals: [
      { id: 'rival', name: 'Alex' },
      { id: 'p-max', name: 'Max' },
    ],
    logs: [
      log('me', '2027-01-01', 10),
      log('me', '2027-01-02', 20),
      log('me', '2027-01-03', 30),
      log('rival', '2027-01-01', 10),
      log('p-max', '2027-01-01', 10),
      log('p-max', '2027-01-02', 20),
      log('p-max', '2027-01-03', 30),
    ],
  });
  // Rival misses day 2; the other two keep going, so nothing is decided yet.
  let outcome = esc.escalationOutcome(c, '2027-01-04');
  assert.deepEqual(outcome.out, ['rival']);
  assert.equal(outcome.decided, false);
  assert.equal(outcome.winner, null);
  assert.equal(outcome.firstOutDayNumber, 2);

  c = makeChallenge({
    ...c,
    logs: c.logs.filter((l) => l.side !== 'p-max' || l.day !== '2027-01-03'),
  });
  // Max misses day 3: me is the last one in and wins.
  outcome = esc.escalationOutcome(c, '2027-01-04');
  assert.deepEqual(outcome.out, ['rival', 'p-max']);
  assert.equal(outcome.decided, true);
  assert.equal(outcome.winner, 'me');
  assert.deepEqual(outcome.firstOut, ['rival']);
  assert.equal(outcome.firstOutDayNumber, 2);

  // Both miss the same day: both are out, nobody wins.
  const tie = makeChallenge({
    logs: [log('me', '2027-01-01', 10), log('rival', '2027-01-01', 10)],
  });
  outcome = esc.escalationOutcome(tie, '2027-01-03');
  assert.deepEqual(outcome.out, ['me', 'rival']);
  assert.deepEqual(outcome.firstOut, ['me', 'rival']);
  assert.equal(outcome.firstOutDayNumber, 2);
  assert.equal(outcome.decided, true);
  assert.equal(outcome.winner, null);

  // Both miss, but on different days: the one who lasted longer wins.
  const later = makeChallenge({
    logs: [
      log('rival', '2027-01-01', 10),
      log('rival', '2027-01-02', 20),
      log('me', '2027-01-01', 10),
    ],
  });
  outcome = esc.escalationOutcome(later, '2027-01-04');
  assert.deepEqual(outcome.out, ['me', 'rival']);
  assert.deepEqual(outcome.firstOut, ['me']);
  assert.equal(outcome.firstOutDayNumber, 2);
  assert.equal(outcome.decided, true);
  assert.equal(outcome.winner, 'rival');
  // The same result stays after the challenge is finished.
  const laterFinished = { ...later, status: 'finished', finishedAt: isoAt('2027-01-04', 12) };
  assert.equal(esc.escalationOutcome(laterFinished).winner, 'rival');

  // Group: out on days 3, 4 and 5 → the last one to miss wins.
  const ladder = makeChallenge({
    rivals: [
      { id: 'rival', name: 'Alex' },
      { id: 'p-max', name: 'Max' },
    ],
    logs: [
      log('rival', '2027-01-01', 10),
      log('rival', '2027-01-02', 20),
      log('p-max', '2027-01-01', 10),
      log('p-max', '2027-01-02', 20),
      log('p-max', '2027-01-03', 30),
      log('me', '2027-01-01', 10),
      log('me', '2027-01-02', 20),
      log('me', '2027-01-03', 30),
      log('me', '2027-01-04', 40),
      log('me', '2027-01-05', 50),
    ],
  });
  outcome = esc.escalationOutcome(ladder, '2027-01-07');
  assert.deepEqual(outcome.out, ['rival', 'p-max', 'me']);
  assert.deepEqual(outcome.firstOut, ['rival']);
  assert.equal(outcome.firstOutDayNumber, 3);
  assert.equal(outcome.decided, true);
  assert.equal(outcome.winner, 'me');

  // Group: the last two miss on the same day → no winner.
  const ladderTie = makeChallenge({
    ...ladder,
    logs: ladder.logs.filter((l) => l.side !== 'me' || l.day < '2027-01-04'),
  });
  outcome = esc.escalationOutcome(ladderTie, '2027-01-07');
  assert.deepEqual(outcome.out, ['rival', 'me', 'p-max']);
  assert.deepEqual(outcome.firstOut, ['rival']);
  assert.equal(outcome.firstOutDayNumber, 3);
  assert.equal(outcome.decided, true);
  assert.equal(outcome.winner, null);
});

test('R16 Einzelspieler: Streak zählt, verpasster Tag beendet sie, verloren markierbar', () => {
  const solo = makeChallenge({
    solo: true,
    rivalName: '',
    logs: [
      log('me', '2027-01-01', 10),
      log('me', '2027-01-02', 20),
      log('me', '2027-01-03', 30),
    ],
  });
  assert.equal(players.isSoloChallenge(solo), true);
  assert.deepEqual(players.rivalsOf(solo), []);
  assert.deepEqual(players.participantIds(solo), ['me']);

  // Today done: streak includes today. Today open: streak runs through yesterday.
  assert.equal(esc.escalationStreak(solo, 'me', '2027-01-03'), 3);
  assert.equal(esc.escalationStreak(solo, 'me', '2027-01-04'), 3);
  assert.equal(esc.escalationBestStreak(solo, 'me', '2027-01-04'), 3);
  assert.equal(esc.escalationDoneDays(solo, 'me', '2027-01-04'), 3);
  assert.equal(esc.escalationOutcome(solo, '2027-01-04').failed, false);
  assert.equal(esc.escalationOutcome(solo, '2027-01-04').decided, false);

  // A partial amount today does not break anything and does not count yet.
  const partial = { ...solo, logs: [...solo.logs, log('me', '2027-01-04', 39)] };
  assert.equal(esc.escalationStreak(partial, 'me', '2027-01-04'), 3);
  assert.equal(esc.escalationToday(partial, 'me', '2027-01-04').done, false);

  // Missed day 2: the streak ends, best streak stays, the solo challenge is lost.
  const broken = { ...solo, logs: solo.logs.filter((l) => l.day !== '2027-01-02') };
  let outcome = esc.escalationOutcome(broken, '2027-01-04');
  assert.equal(outcome.solo, true);
  assert.equal(outcome.failed, true);
  assert.equal(outcome.decided, true);
  assert.equal(outcome.winner, null);
  assert.deepEqual(outcome.out, ['me']);
  assert.deepEqual(outcome.firstOut, ['me']);
  assert.equal(outcome.firstOutDayNumber, 2);
  assert.deepEqual(esc.escalationMissedDays(broken, 'me', '2027-01-04'), ['2027-01-02']);
  assert.equal(esc.escalationStreak(broken, 'me', '2027-01-04'), 0);
  assert.equal(esc.escalationBestStreak(broken, 'me', '2027-01-04'), 1);
  assert.equal(esc.escalationDoneDays(broken, 'me', '2027-01-04'), 2);

  // Marked as lost on day 4 (finishedAt): the open finish day is not a missed day.
  const lost = { ...broken, status: 'finished', finishedAt: isoAt('2027-01-04', 12) };
  outcome = esc.escalationOutcome(lost);
  assert.equal(outcome.failed, true);
  assert.deepEqual(esc.escalationMissedDays(lost, 'me'), ['2027-01-02']);

  // Finishing on day 2 before the goal: the open finish day does not count as missed.
  const doneEarly = {
    ...solo,
    logs: [log('me', '2027-01-01', 10)],
    status: 'finished',
    finishedAt: isoAt('2027-01-02', 12),
  };
  assert.deepEqual(esc.escalationMissedDays(doneEarly, 'me'), []);
  assert.equal(esc.escalationOutcome(doneEarly).failed, false);
});

test('R16 Rangfolge und direkter Vergleich richten sich nach geschafften Tagen', () => {
  const c = makeChallenge({
    rivals: [
      { id: 'rival', name: 'Alex' },
      { id: 'p-max', name: 'Max' },
    ],
    logs: [
      log('me', '2027-01-01', 10),
      log('me', '2027-01-02', 20),
      log('me', '2027-01-03', 30),
      log('rival', '2027-01-01', 10),
      log('p-max', '2027-01-01', 10),
      log('p-max', '2027-01-02', 20),
      log('p-max', '2027-01-03', 30),
    ],
  });
  const ranking = esc.escalationRanking(c, '2027-01-04');
  assert.deepEqual(
    ranking.map((r) => [r.id, r.value, r.rank]),
    [
      ['me', 3, 1],
      ['p-max', 3, 1],
      ['rival', 1, 3],
    ],
  );

  // Finished duel: rival is out first, so the head-to-head counts it as a win.
  const finished = {
    ...c,
    rivals: undefined,
    rivalName: 'Alex',
    status: 'finished',
    finishedAt: isoAt('2027-01-04', 12),
    logs: [
      log('me', '2027-01-01', 10),
      log('me', '2027-01-02', 20),
      log('me', '2027-01-03', 30),
      log('me', '2027-01-04', 40),
      log('rival', '2027-01-01', 10),
    ],
  };
  delete finished.rivals;
  const h2h = buildH2H([finished], 'Lukas', 'me', 'name:alex');
  assert.equal(h2h.shared.length, 1);
  assert.equal(h2h.shared[0].leader, 'a');
  assert.equal(h2h.aWins, 1);
  assert.equal(h2h.bWins, 0);
});

test('R16 Meldungen: Regeln, Ergebnis und Erinnerung in DE und EN ohne offene Platzhalter', () => {
  const vars = {
    day: 3,
    total: 30,
    date: '2. Jan.',
    n: 30,
    name: 'Alex',
    names: 'Alex, Max',
    done: 2,
    streak: '2 Tage',
    start: '10 Wdh.',
    step: '10',
    cap: '500 Wdh.',
    goal: '30 Wdh.',
    amount: '10',
    left: '20 Wdh.',
    sport: 'Seilspringen',
    title: 'Test',
    unit: 'Wdh.',
  };
  const keys = [
    'escBadge', 'escSoloBadge', 'escDaysUnit', 'escLostTitle', 'escSoloWonTitle',
    'escSoloLostBody', 'escSoloDoneBody', 'escNoneOut', 'escAllIn', 'escFirstOutOne',
    'escFirstOutMany', 'escSoloLostLead', 'escMissedRow', 'escRuleFixed', 'escRuleStep',
    'escRuleDouble', 'escRuleCap', 'escSection', 'escSportLabel', 'escSportPlaceholder',
    'escOwnSport', 'escStartLabel', 'escKindLabel', 'escKindFixed', 'escKindFixedDesc',
    'escKindStep', 'escKindStepDesc', 'escKindDouble', 'escKindDoubleDesc', 'escStepLabel',
    'escCapLabel', 'escCapDesc', 'escPreviewTitle', 'escPreviewSub', 'escPreviewInvalid',
    'escDayShort', 'escTitlePattern', 'escTemplateTitle', 'escSoloHint', 'errEscSport',
    'errEscStart', 'errEscStep', 'errEscCap', 'escDayOf', 'escBeforeTitle', 'escBeforeBody',
    'escGoalLabel', 'escProgress', 'escLeft', 'escDoneToday', 'escSpreadHint', 'escAddCta',
    'escAddMoreCta', 'escOutTitle', 'escOutLine', 'escStreakEndedTitle', 'escDoneStats',
    'escBestStreak', 'escNext', 'escMarkLost', 'escMarkLostTitle', 'escMarkLostBody',
    'reminderEscBody',
  ];
  for (const key of keys) {
    for (const lang of ['de', 'en']) {
      const text = translate(lang, key, vars);
      assert.notEqual(text, key, `${lang}.${key} is missing`);
      assert.ok(text.length >= 3, `${lang}.${key} is too short`);
      assert.doesNotMatch(text, /\{[a-zA-Z]+\}/, `${lang}.${key} has an open placeholder: ${text}`);
    }
    assert.notEqual(translate('de', key), translate('en', key), `${key} is not translated`);
  }
  assert.match(translate('de', 'escSpreadHint'), /nicht am Stück/);
  assert.equal(translate('de', 'escFirstOutOne', { name: 'Alex', day: 2 }), 'Alex hat zuerst ausgesetzt: Tag 2.');
  assert.equal(
    translate('en', 'escFirstOutOne', { name: 'Alex', day: 2 }),
    'Alex was the first to miss a day: day 2.',
  );
  assert.match(translate('de', 'reminderEscBody', vars), /Tag 3/);
  assert.match(translate('de', 'reminderEscBody', vars), /30 Wdh\./);

  const rule = (cfg) =>
    esc.escalationRuleText(cfg, 'Wdh.', (key, v) => translate('de', key, v), (n) => String(n));
  assert.equal(rule(CONFIG_FIXED), 'jeden Tag 5 Wdh.');
  assert.equal(rule(CONFIG_STEP), 'Tag 1: 10 Wdh., jeden Tag +10, max. 500 Wdh.');
  assert.equal(rule(CONFIG_DOUBLE), 'Tag 1: 10 Wdh., jeden Tag doppelt, max. 500 Wdh.');
  assert.equal(rule({ start: 10, kind: 'double' }), 'Tag 1: 10 Wdh., jeden Tag doppelt');
});

test('R16 Speichern: Eskalation und Einzelspieler überstehen Laden, ungültige Werte fallen weg', () => {
  assert.equal(STATE_VERSION, 12);
  const makeState = (challenges) => ({
    version: 12,
    lang: 'de',
    theme: 'dark',
    meName: 'Lukas',
    selectedId: challenges[0]?.id ?? null,
    challenges,
    drafts: [],
    onboardingDone: true,
  });

  const soloRaw = makeChallenge({
    solo: true,
    rivalName: '',
    rivals: [{ id: 'rival', name: 'Alex' }],
    logs: [log('me', '2027-01-01', 4), log('me', '2027-01-01', 6)],
  });
  const loaded = normalizeAppState(makeState([soloRaw]));
  assert.ok(loaded);
  const ch = loaded.challenges[0];
  assert.deepEqual(ch.escalation, CONFIG_STEP);
  assert.equal(ch.solo, true);
  assert.equal(ch.rivalName, '');
  assert.deepEqual(players.rivalsOf(ch), []);
  assert.deepEqual(players.participantIds(ch), ['me']);
  assert.equal(players.defaultReviewer(ch, 'me'), 'me');
  assert.equal(ch.logs.length, 2);
  assert.equal(esc.escalationAmountOn(ch, 'me', '2027-01-01'), 10);
  const roundtrip = normalizeAppState(makeState([ch]));
  assert.deepEqual(roundtrip.challenges[0].escalation, CONFIG_STEP);
  assert.equal(roundtrip.challenges[0].solo, true);

  // Solo without escalation is not a thing: the rival name is required again.
  assert.equal(
    normalizeAppState(makeState([makeChallenge({ solo: true, rivalName: '', escalation: undefined })])),
    null,
  );
  const plain = normalizeAppState(
    makeState([makeChallenge({ solo: true, rivalName: 'Max', escalation: undefined })]),
  );
  assert.ok(plain);
  assert.equal(plain.challenges[0].solo, undefined);
  assert.equal(plain.challenges[0].escalation, undefined);
  assert.deepEqual(players.participantIds(plain.challenges[0]), ['me', 'rival']);

  // Invalid configs are dropped instead of breaking the challenge.
  const dropped = normalizeAppState(
    makeState([makeChallenge({ escalation: { start: 0, kind: 'fixed' } })]),
  );
  assert.equal(dropped.challenges[0].escalation, undefined);
  const noStep = normalizeAppState(makeState([makeChallenge({ escalation: { start: 10, kind: 'step' } })]));
  assert.equal(noStep.challenges[0].escalation, undefined);
  const badKind = normalizeAppState(makeState([makeChallenge({ escalation: { start: 10, kind: 'weird' } })]));
  assert.equal(badKind.challenges[0].escalation, undefined);
  const capBelowStart = normalizeAppState(
    makeState([makeChallenge({ solo: true, rivalName: '', escalation: { start: 10, kind: 'double', cap: 5 } })]),
  );
  assert.deepEqual(capBelowStart.challenges[0].escalation, { start: 10, kind: 'double' });
});
