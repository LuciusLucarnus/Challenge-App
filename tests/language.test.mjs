import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Node runs TypeScript directly, but app modules import each other without
// file extensions. These hooks add the .ts extension and replace native
// Expo modules with tiny stubs so state and backup logic can be tested.
const STUB_URL =
  'data:text/javascript,' +
  encodeURIComponent(`
export const Platform = { OS: 'web' };
export class File {}
export const Paths = {};
export const DocumentPicker = {};
export const Sharing = {};
export default {};
`);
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

const lang = await import('../src/lib/language.ts');
const { normalizeAppState, STATE_VERSION } = await import('../src/lib/state.ts');
const {
  BACKUP_VERSION,
  backupSummary,
  mergeBackupState,
  parseBackup,
  serializeBackup,
} = await import('../src/lib/backup.ts');

// --- Fixtures -------------------------------------------------------------

function makeCourse(overrides = {}) {
  return {
    id: 'lang-1',
    title: 'Geheimsprache 2027',
    language: 'es',
    code: 'GEHEIM',
    startDate: '2027-01-01',
    createdAt: '2027-01-01T09:00:00.000Z',
    members: [{ id: 'me', name: 'Lukas', learnedDays: [1, 2, 3] }],
    ...overrides,
  };
}

function makeChallenge() {
  return {
    id: 'c1',
    type: 'custom',
    tracking: 'sum',
    proof: 'none',
    title: 'Test',
    rivalName: 'Max',
    code: 'ABCDEF',
    stake: '',
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    status: 'active',
    createdAt: '2027-01-01T09:00:00.000Z',
    tasks: [],
    unit: 'km',
    dailyPoints: 100,
    higherWins: true,
    logs: [],
  };
}

function makeState(extra = {}) {
  return {
    version: 10,
    lang: 'de',
    theme: 'dark',
    meName: 'Lukas',
    selectedId: 'c1',
    challenges: [makeChallenge()],
    drafts: [],
    onboardingDone: true,
    ...extra,
  };
}

// --- Word lists -----------------------------------------------------------

test('Wortlisten: Tag 1 ist Hello und Hola, jede Liste hat mindestens 60 Wörter', () => {
  assert.equal(lang.COURSE_DAYS, 365);
  assert.deepEqual(
    lang.SECRET_LANGUAGES.map((item) => item.id),
    ['en', 'es'],
  );
  assert.equal(lang.wordForDay('en', 1).word, 'Hello');
  assert.equal(lang.wordForDay('es', 1).word, 'Hola');
  assert.equal(lang.wordForDay('en', 1).de, 'Hallo');
  assert.equal(lang.wordForDay('es', 1).de, 'Hallo');
  for (const id of ['en', 'es']) {
    const words = lang.wordsOf(id);
    assert.ok(words.length >= 60, `${id} has only ${words.length} words`);
    assert.ok(words.length <= 365, `${id} has more than 365 words`);
    assert.equal(lang.isGrowing(id), true);
    assert.equal(lang.wordCount(id), words.length);
  }
});

test('Wortlisten: jedes Wort hat Aussprache, Bedeutung und Beispiel, keine Dubletten', () => {
  for (const id of ['en', 'es']) {
    const words = lang.wordsOf(id);
    assert.equal(new Set(words.map((w) => w.word)).size, words.length, `${id} duplicate word`);
    assert.equal(new Set(words.map((w) => w.de)).size, words.length, `${id} duplicate German meaning`);
    assert.equal(new Set(words.map((w) => w.en)).size, words.length, `${id} duplicate English meaning`);
    for (const word of words) {
      assert.ok(word.word.trim().length > 0);
      assert.ok(word.pron.startsWith('/') && word.pron.endsWith('/'), `pron for ${word.word}`);
      assert.ok(word.de.trim().length > 0, `de for ${word.word}`);
      assert.ok(word.en.trim().length > 0, `en for ${word.word}`);
      assert.ok(word.example.trim().length > 0, `example for ${word.word}`);
      assert.ok(word.example.length <= 60, `example for ${word.word} is too long`);
    }
  }
});

test('Wortlisten: Fälligkeit Tag 1 bis 365, fehlende Tage werden nicht erfunden', () => {
  for (const id of ['en', 'es']) {
    const count = lang.wordCount(id);
    for (let day = 1; day <= 365; day++) {
      const word = lang.wordForDay(id, day);
      if (day <= count) assert.ok(word, `${id} day ${day} must have a word`);
      else assert.equal(word, undefined, `${id} day ${day} must stay empty`);
    }
    assert.equal(lang.wordForDay(id, 0), undefined);
    assert.equal(lang.wordForDay(id, 366), undefined);
    assert.equal(lang.wordForDay(id, 1.5), undefined);
  }
});

// --- Dates and due day ----------------------------------------------------

test('Fälligkeit: Tag 1 bis 365 folgt dem Kalender', () => {
  const start = '2027-01-01';
  assert.equal(lang.courseDay(start, '2027-01-01'), 1);
  assert.equal(lang.courseDay(start, '2026-12-31'), 0);
  assert.equal(lang.courseDay(start, '2027-01-12'), 12);
  assert.equal(lang.dateOfCourseDay(start, 1), '2027-01-01');
  assert.equal(lang.dateOfCourseDay(start, 32), '2027-02-01');
  assert.equal(lang.dateOfCourseDay(start, 365), '2027-12-31');
  for (let day = 1; day <= 365; day++) {
    assert.equal(lang.courseDay(start, lang.dateOfCourseDay(start, day)), day);
  }
  // Leap year 2028 keeps day numbers stable through February.
  assert.equal(lang.dateOfCourseDay('2028-01-01', 60), '2028-02-29');
  assert.equal(lang.courseDay('2028-01-01', '2028-02-29'), 60);
});

test('Tageskarte: wählt das Wort des richtigen Tages und den Lernstand', () => {
  const course = makeCourse({ members: [{ id: 'me', name: 'Lukas', learnedDays: [1, 2, 3] }] });
  const day3 = lang.todayInfo(course, '2027-01-03');
  assert.equal(day3.day, 3);
  assert.equal(day3.word.word, 'Por favor');
  assert.equal(day3.learned, true);

  const day4 = lang.todayInfo(course, '2027-01-04');
  assert.equal(day4.day, 4);
  assert.equal(day4.word.word, 'Gracias');
  assert.equal(day4.learned, false);

  // Day 1 on the start date, day 365 on the last day, beyond that the year is full.
  assert.equal(lang.todayInfo(course, '2027-01-01').day, 1);
  assert.equal(lang.todayInfo(course, '2027-12-31').day, 365);
  assert.equal(lang.todayInfo(course, '2027-12-31').word, undefined);
  assert.equal(lang.todayInfo(course, '2028-01-01').day, 366);
  assert.equal(lang.todayInfo(course, '2028-01-01').word, undefined);
  assert.equal(lang.todayInfo(course, '2026-12-31').day, 0);
  assert.equal(lang.todayInfo(course, '2026-12-31').learned, false);

  // Days beyond the growing list stay pending, never invented.
  const lastWord = lang.wordCount('es');
  const nextDay = lang.dateOfCourseDay('2027-01-01', lastWord + 1);
  const pending = lang.todayInfo(course, nextDay);
  assert.equal(pending.day, lastWord + 1);
  assert.equal(pending.word, undefined);
  const last = lang.todayInfo(course, lang.dateOfCourseDay('2027-01-01', lastWord));
  assert.ok(last.word);
});

// --- Streak ---------------------------------------------------------------

test('Serie: zählt aufeinanderfolgende Tage, ein verpasster Tag bricht sie', () => {
  assert.equal(lang.currentStreak([1, 2, 3], 3), 3);
  // Today is still open, so the streak from yesterday stays visible.
  assert.equal(lang.currentStreak([1, 2, 3], 4), 3);
  // Day 3 was missed, day 4 is learned: only the new run counts.
  assert.equal(lang.currentStreak([1, 2, 4], 4), 1);
  // Yesterday learned, today open.
  assert.equal(lang.currentStreak([1, 2, 4], 5), 1);
  // Day 5 was missed as well: the old run is gone.
  assert.equal(lang.currentStreak([1, 2, 4], 6), 0);
  assert.equal(lang.currentStreak([], 1), 0);
  assert.equal(lang.currentStreak([5], 5), 1);
  assert.equal(lang.currentStreak([1, 1, 2], 2), 2);
});

// --- Progress and calendar ------------------------------------------------

test('Fortschritt: zählt gelernte Wörter und Meilensteine', () => {
  assert.equal(lang.learnedCount([1, 2, 3]), 3);
  assert.equal(lang.learnedCount([3, 1, 2, 2]), 3);
  assert.equal(lang.learnedCount([0, 366, 400]), 0);
  assert.deepEqual(lang.reachedMilestones(0), []);
  assert.deepEqual(lang.reachedMilestones(6), []);
  assert.deepEqual(lang.reachedMilestones(7), [7]);
  assert.deepEqual(lang.reachedMilestones(30), [7, 30]);
  assert.deepEqual(lang.reachedMilestones(100), [7, 30, 100]);
  assert.deepEqual(lang.reachedMilestones(365), [7, 30, 100, 365]);
  assert.equal(lang.nextMilestone(0), 7);
  assert.equal(lang.nextMilestone(7), 30);
  assert.equal(lang.nextMilestone(30), 100);
  assert.equal(lang.nextMilestone(100), 365);
  assert.equal(lang.nextMilestone(365), null);
});

test('Kalender: gelernt, verpasst, heute und kommend über 365 Tage', () => {
  const course = makeCourse({
    members: [{ id: 'me', name: 'Lukas', learnedDays: [1, 2, 4] }],
  });
  const states = lang.calendarStates(course, '2027-01-05');
  assert.equal(states.length, 365);
  assert.equal(states[0], 'learned'); // day 1
  assert.equal(states[1], 'learned'); // day 2
  assert.equal(states[2], 'missed'); // day 3
  assert.equal(states[3], 'learned'); // day 4
  assert.equal(states[4], 'today'); // day 5
  assert.equal(states[5], 'upcoming'); // day 6
  // Day 5 learned, day 6 open.
  const todayStates = lang.calendarStates(course, '2027-01-04');
  assert.equal(todayStates[3], 'learned');
  assert.equal(todayStates[4], 'upcoming');
  // Days past the growing list are "far", not missed and not today.
  const lastWord = lang.wordCount('es');
  assert.equal(states[lastWord - 1], 'upcoming');
  const afterList = lang.dateOfCourseDay('2027-01-01', lastWord + 2);
  const later = lang.calendarStates(course, afterList);
  assert.equal(later[lastWord], 'far');
  assert.equal(later[lastWord + 1], 'far');
  const counts = lang.calendarCounts(states);
  assert.deepEqual(counts, { learned: 3, missed: 1, open: 361 });
});

// --- Quiz -----------------------------------------------------------------

test('Wiederholen: vier Antworten pro Frage, falsche Wörter zuerst', () => {
  assert.deepEqual(lang.buildQuiz('es', [1, 2, 3], [], 5), []);
  assert.deepEqual(lang.buildQuiz('es', [], [], 5), []);

  const learned = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const quiz = lang.buildQuiz('es', learned, [4, 9], 4, () => 0.42);
  assert.equal(quiz.length, 4);
  assert.deepEqual(new Set(quiz.slice(0, 2).map((q) => q.day)), new Set([4, 9]));
  for (const question of quiz) {
    assert.ok(learned.includes(question.day));
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options).size, 4);
    assert.ok(question.options.includes(question.day));
    const meaningsDe = question.options.map((day) => lang.wordForDay('es', day).de);
    const meaningsEn = question.options.map((day) => lang.wordForDay('es', day).en);
    assert.equal(new Set(meaningsDe).size, 4);
    assert.equal(new Set(meaningsEn).size, 4);
  }

  // Full round: never more questions than learned words.
  const all = lang.buildQuiz('en', [1, 2, 3, 4], [], 5, () => 0.1);
  assert.equal(all.length, 4);
  // Backlog entries that are not learned are ignored.
  const filtered = lang.buildQuiz('es', [1, 2, 3, 4], [99, 77], 2, () => 0.3);
  assert.equal(filtered.length, 2);
  for (const q of filtered) assert.ok(q.day >= 1 && q.day <= 4);
});

// --- Group ----------------------------------------------------------------

test('Gruppe: Freunde lernen deterministisch mit, eigene Tage zählen echt', () => {
  const course = makeCourse({
    members: [
      { id: 'me', name: 'Lukas', learnedDays: [4] },
      { id: 'p-1', name: 'Mia', learnedDays: [] },
    ],
  });
  const me = course.members[0];
  const friend = course.members[1];
  assert.equal(lang.memberLearnedOn(course, me, 4), true);
  assert.equal(lang.memberLearnedOn(course, me, 5), false);
  // Friends are stable across calls and only learn days that have a word.
  const first = lang.memberLearnedOn(course, friend, 3);
  assert.equal(lang.memberLearnedOn(course, friend, 3), first);
  assert.equal(lang.memberLearnedOn(course, friend, lang.wordCount('es') + 1), false);
  assert.equal(lang.memberLearnedOn(course, friend, 0), false);
  let learnedDays = 0;
  for (let day = 1; day <= 40; day++) {
    if (lang.memberLearnedOn(course, friend, day)) learnedDays += 1;
  }
  assert.ok(learnedDays > 10 && learnedDays < 40, `friend learned ${learnedDays} of 40 days`);
});

// --- Messages -------------------------------------------------------------

test('Teilen: Text verrät weder Wort noch Bedeutung noch Beispiel', () => {
  const info = lang.todayInfo(makeCourse(), '2027-01-12');
  assert.equal(info.word.word, 'Agua');
  const text = lang.shareMessage({
    title: 'Geheimsprache 2027',
    languageName: 'Spanisch',
    day: info.day,
    streak: 12,
    learned: 12,
    lang: 'de',
  });
  assert.ok(text.includes('Tag 12 gelernt'));
  assert.ok(text.includes('12 Tage in Folge'));
  assert.ok(!text.includes(info.word.word));
  assert.ok(!text.includes(info.word.de));
  assert.ok(!text.includes(info.word.pron));
  assert.ok(!text.includes(info.word.example));

  const en = lang.shareMessage({
    title: 'Secret language 2027',
    languageName: 'Spanish',
    day: 1,
    streak: 1,
    learned: 1,
    lang: 'en',
  });
  assert.ok(en.includes('day 1 learned'));
  assert.ok(en.includes('1 day in a row'));
  assert.ok(!en.includes('Hola'));

  const invite = lang.inviteMessage({
    title: 'Geheimsprache 2027',
    languageName: 'Spanisch',
    code: 'GEHEIM',
    lang: 'de',
  });
  assert.ok(invite.includes('GEHEIM'));
  assert.ok(invite.includes('Spanisch'));
});

// --- Migration ------------------------------------------------------------

test('Migration: alter Stand ohne Geheimsprache bleibt verlustfrei', () => {
  const old = makeState();
  delete old.version;
  const normalized = normalizeAppState(old);
  assert.ok(normalized);
  assert.equal(normalized.version, STATE_VERSION);
  assert.equal(normalized.version, 12);
  assert.equal(normalized.language, undefined);
  assert.equal(normalized.challenges.length, 1);
  assert.equal(normalized.challenges[0].id, 'c1');
  assert.equal(normalized.meName, 'Lukas');
  assert.deepEqual(normalized.drafts, []);
});

test('Migration: Stand mit Geheimsprache wird geprüft und bereinigt', () => {
  const raw = makeState({
    language: makeCourse({
      members: [
        { id: 'p-1', name: ' Mia ', learnedDays: [2] },
        { id: 'me', name: 'Lukas', learnedDays: [3, 1, 3, 0, 366, 'x', 2.5] },
      ],
      reviewBacklog: [5, 5, 0, 999],
      unknownField: 'ignored',
    }),
  });
  const normalized = normalizeAppState(raw);
  assert.ok(normalized);
  assert.equal(normalized.language.id, 'lang-1');
  assert.equal(normalized.language.members[0].id, 'me');
  assert.deepEqual(normalized.language.members[0].learnedDays, [1, 3]);
  assert.equal(normalized.language.members[1].name, 'Mia');
  assert.deepEqual(normalized.language.reviewBacklog, [5]);
  assert.equal(normalized.language.unknownField, undefined);
});

test('Migration: kaputte Geheimsprache wird verworfen, der Rest bleibt', () => {
  for (const broken of [
    { ...makeCourse(), language: 'fr' },
    { ...makeCourse(), code: 'X' },
    { ...makeCourse(), members: [{ id: 'p-1', name: 'Mia', learnedDays: [] }] },
    { ...makeCourse(), members: [] },
    { ...makeCourse(), startDate: 'morgen' },
  ]) {
    const normalized = normalizeAppState(makeState({ language: broken }));
    assert.ok(normalized, 'state must stay valid');
    assert.equal(normalized.language, undefined);
    assert.equal(normalized.challenges.length, 1);
  }
});

// --- Backup ---------------------------------------------------------------

test('Backup: Geheimsprache übersteht Export und Import', () => {
  const state = normalizeAppState(makeState({ language: makeCourse() }));
  assert.ok(state);
  assert.equal(BACKUP_VERSION, 12);
  const text = serializeBackup(state);
  const parsed = parseBackup(text);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.summary.schemaVersion, 12);
  assert.deepEqual(parsed.state.language, makeCourse());
  assert.deepEqual(parsed.summary.language, {
    title: 'Geheimsprache 2027',
    language: 'es',
    learned: 3,
  });
  assert.deepEqual(backupSummary(state).language, parsed.summary.language);
});

test('Backup: ältere Sicherung ohne Geheimsprache und neuere Version', () => {
  const old = JSON.stringify({
    app: 'duell',
    kind: 'duell-backup',
    version: 9,
    exportedAt: '2026-12-20T09:00:00.000Z',
    state: makeState({ version: 9 }),
  });
  const parsedOld = parseBackup(old);
  assert.equal(parsedOld.ok, true);
  assert.equal(parsedOld.summary.schemaVersion, 9);
  assert.equal(parsedOld.state.version, 12);
  assert.equal(parsedOld.state.language, undefined);
  assert.equal(parsedOld.summary.language, null);

  const newer = JSON.stringify({
    app: 'duell',
    kind: 'duell-backup',
    version: 13,
    state: makeState({ language: makeCourse() }),
  });
  assert.deepEqual(parseBackup(newer), { ok: false, error: 'version' });
});

test('Backup zusammenführen: Geheimsprache wird übernommen und nicht doppelt', () => {
  const localState = normalizeAppState(makeState());
  const incoming = normalizeAppState(
    makeState({
      challenges: [],
      selectedId: null,
      language: makeCourse({ members: [{ id: 'me', name: 'Lukas', learnedDays: [1, 2, 3] }] }),
    }),
  );
  assert.ok(localState && incoming);

  const first = mergeBackupState(localState, incoming);
  assert.equal(first.ok, true);
  assert.equal(first.addedLanguage, true);
  assert.equal(first.addedLanguageDays, 3);
  assert.deepEqual(first.state.language, makeCourse());

  const second = mergeBackupState(first.state, incoming);
  assert.equal(second.ok, true);
  assert.equal(second.addedLanguage, false);
  assert.equal(second.addedLanguageDays, 0);
  assert.equal(second.addedChallenges, 0);
  assert.deepEqual(second.state.language, first.state.language);
});

test('Backup zusammenführen: gleicher Kurs ergänzt Tage und Freunde', () => {
  const localState = normalizeAppState(
    makeState({
      language: makeCourse({
        members: [
          { id: 'me', name: 'Lukas', learnedDays: [1, 2] },
          { id: 'p-1', name: 'Mia', learnedDays: [] },
        ],
      }),
    }),
  );
  const incoming = normalizeAppState(
    makeState({
      challenges: [],
      selectedId: null,
      language: makeCourse({
        members: [
          { id: 'me', name: 'Lukas', learnedDays: [2, 3, 4] },
          { id: 'p-2', name: 'Jonas', learnedDays: [] },
        ],
        reviewBacklog: [4, 2],
      }),
    }),
  );
  assert.ok(localState && incoming);
  const merged = mergeBackupState(localState, incoming);
  assert.equal(merged.ok, true);
  assert.equal(merged.addedLanguage, false);
  assert.equal(merged.addedLanguageDays, 2);
  const me = merged.state.language.members.find((member) => member.id === 'me');
  assert.deepEqual(me.learnedDays, [1, 2, 3, 4]);
  assert.deepEqual(
    merged.state.language.members.map((member) => member.name),
    ['Lukas', 'Mia', 'Jonas'],
  );
  assert.deepEqual(merged.state.language.reviewBacklog, [2, 4]);
});

test('Backup zusammenführen: ein anderer lokaler Kurs bleibt unangetastet', () => {
  const localCourse = makeCourse({
    id: 'lang-local',
    language: 'en',
    title: 'Meine Sprache',
    members: [{ id: 'me', name: 'Lukas', learnedDays: [1] }],
  });
  const localState = normalizeAppState(makeState({ language: localCourse }));
  const incoming = normalizeAppState(
    makeState({ challenges: [], selectedId: null, language: makeCourse() }),
  );
  assert.ok(localState && incoming);
  const merged = mergeBackupState(localState, incoming);
  assert.equal(merged.ok, true);
  assert.equal(merged.addedLanguage, false);
  assert.equal(merged.addedLanguageDays, 0);
  assert.deepEqual(merged.state.language, localCourse);
});

// --- Round 12 hardening -----------------------------------------------------

test('Bedeutung: folgt der Oberflaeche, wiederholt aber nie das Wort selbst', () => {
  const es = lang.wordForDay('es', 1);
  const en = lang.wordForDay('en', 1);
  assert.equal(lang.meaningIn(es, 'es', 'de'), 'Hallo');
  assert.equal(lang.meaningIn(es, 'es', 'en'), 'Hello');
  assert.equal(lang.meaningIn(en, 'en', 'de'), 'Hallo');
  // Interface already English and target English: show the German meaning.
  assert.equal(lang.meaningIn(en, 'en', 'en'), 'Hallo');
});

test('Kalender: vor dem Starttag ist kein Tag verpasst', () => {
  const fresh = makeCourse({ members: [{ id: 'me', name: 'Lukas', learnedDays: [] }] });
  const states = lang.calendarStates(fresh, '2026-12-31');
  assert.deepEqual(lang.calendarCounts(states), { learned: 0, missed: 0, open: 365 });
  assert.equal(states[0], 'upcoming');
});

test('Migration: unmoegliche Daten und kaputte Lernstaende verwerfen den Kurs', () => {
  for (const broken of [
    { ...makeCourse(), startDate: '2027-02-31' },
    { ...makeCourse(), startDate: '2027-13-45' },
    { ...makeCourse(), members: [{ id: 'me', name: 'Lukas', learnedDays: 'kaputt' }] },
    { ...makeCourse(), members: [{ id: 'me', name: 'Lukas' }] },
  ]) {
    const normalized = normalizeAppState(makeState({ language: broken }));
    assert.ok(normalized, 'state must stay valid');
    assert.equal(normalized.language, undefined);
    assert.equal(normalized.challenges.length, 1);
  }
});

test('Backup zusammenfuehren: gleicher Name ergaenzt keinen doppelten Freund', () => {
  const localState = normalizeAppState(
    makeState({
      language: makeCourse({
        members: [
          { id: 'me', name: 'Lukas', learnedDays: [1] },
          { id: 'p-1', name: 'Mia', learnedDays: [] },
        ],
      }),
    }),
  );
  const incoming = normalizeAppState(
    makeState({
      challenges: [],
      selectedId: null,
      language: makeCourse({
        members: [
          { id: 'me', name: 'Lukas', learnedDays: [2] },
          { id: 'p-2', name: 'mia', learnedDays: [] },
          { id: 'p-3', name: 'Jonas', learnedDays: [] },
        ],
      }),
    }),
  );
  assert.ok(localState && incoming);
  const merged = mergeBackupState(localState, incoming);
  assert.equal(merged.ok, true);
  assert.deepEqual(
    merged.state.language.members.map((member) => member.name),
    ['Lukas', 'Mia', 'Jonas'],
  );
});
