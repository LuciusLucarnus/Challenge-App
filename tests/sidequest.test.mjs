import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeBase64Utf8,
  missingSideQuestFields,
  parseSideQuestInput,
  parseSideQuestJson,
  parseSideQuestLink,
  parseSideQuestNumber,
  parseSideQuestText,
  sideQuestChallengeFields,
} from '../src/lib/sidequest.ts';

const b64 = (value) => Buffer.from(JSON.stringify(value), 'utf8').toString('base64');
const b64Url = (value) =>
  Buffer.from(JSON.stringify(value), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const exampleJson = {
  source: 'sidequest',
  version: 1,
  questId: 'camino-francés',
  title: 'Camino Francés',
  durationDays: 90,
  tracking: 'counter',
  goal: 800,
  unit: 'km',
  tasks: ['Erste Etappe planen', 'Schuhe einlaufen', 'Startdatum festlegen'],
  proof: 'optional',
  language: 'de',
};

// --- JSON -----------------------------------------------------------------

test('JSON: gueltiges Beispiel wird vollstaendig uebernommen', () => {
  const res = parseSideQuestInput(JSON.stringify(exampleJson));
  assert.equal(res.ok, true);
  assert.deepEqual(res.template, {
    format: 'json',
    questId: 'camino-francés',
    questName: 'Camino Francés',
    title: 'Camino Francés',
    durationDays: 90,
    tracking: 'counter',
    goal: 800,
    unit: 'km',
    tasks: ['Erste Etappe planen', 'Schuhe einlaufen', 'Startdatum festlegen'],
    proof: 'optional',
  });
});

test('JSON: unbekannte Felder und language werden still uebergangen', () => {
  const res = parseSideQuestJson({
    ...exampleJson,
    language: 'en',
    color: '#ff0000',
    nested: { deeply: { secret: true } },
  });
  assert.equal(res.ok, true);
  assert.equal('language' in res.template, false);
  assert.equal('color' in res.template, false);
  assert.equal('nested' in res.template, false);
  assert.equal(JSON.stringify(res.template).includes('deeply'), false);
});

test('JSON: checkliste reicht tasks durch', () => {
  const res = parseSideQuestInput(
    JSON.stringify({
      source: 'sidequest',
      version: 1,
      title: 'Wohnung ordnen',
      durationDays: 28,
      tracking: 'checklist',
      tasks: ['Kleiderschrank', 'Küche'],
      proof: 'none',
    }),
  );
  assert.equal(res.ok, true);
  assert.equal(res.template.tracking, 'checklist');
  assert.deepEqual(res.template.tasks, ['Kleiderschrank', 'Küche']);
  assert.equal(res.template.goal, undefined);
  assert.equal(res.template.questId, undefined);
  assert.equal(res.template.questName, 'Wohnung ordnen');
});

test('JSON: fremde Quelle wird abgelehnt', () => {
  for (const source of ['other', undefined, null, 'SideQuest', 1]) {
    const res = parseSideQuestInput(JSON.stringify({ source, version: 1, title: 'X' }));
    assert.equal(res.ok, false);
    assert.equal(res.error, 'not-sidequest');
  }
});

test('JSON: fremdes Objekt ohne SideQuest-Felder wird abgelehnt', () => {
  const res = parseSideQuestInput('{"foo": 1}');
  assert.equal(res.ok, false);
  assert.equal(res.error, 'not-sidequest');
  const arr = parseSideQuestInput('[1, 2, 3]');
  assert.equal(arr.ok, false);
  assert.equal(arr.error, 'not-sidequest');
});

test('JSON: Version 1 ist Pflicht', () => {
  for (const version of [2, 0, 1.5, '1', undefined, null]) {
    const res = parseSideQuestInput(JSON.stringify({ ...exampleJson, version }));
    assert.equal(res.ok, false, `version ${String(version)}`);
    assert.equal(res.error, 'version');
  }
});

test('JSON: kaputtes JSON liefert invalid-json', () => {
  const res = parseSideQuestInput('{"source": "sidequest", "version": 1, "title": "Camino"');
  assert.equal(res.ok, false);
  assert.equal(res.error, 'invalid-json');
});

test('JSON: fehlende oder ungueltige Felder bleiben leer statt zu scheitern', () => {
  const res = parseSideQuestJson({
    source: 'sidequest',
    version: 1,
    title: '   ',
    durationDays: 0,
    tracking: 'irgendwas',
    goal: -5,
    unit: 7,
    tasks: ['  Erste Etappe  ', 3, '', 'Schuhe einlaufen'],
    proof: 'manchmal',
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.template, {
    format: 'json',
    tasks: ['Erste Etappe', 'Schuhe einlaufen'],
  });
  assert.deepEqual(missingSideQuestFields(res.template), [
    'title',
    'durationDays',
    'tracking',
    'goal',
    'unit',
    'proof',
  ]);
});

test('JSON: Dauer muss ganze Tage im erlaubten Bereich sein', () => {
  const withDuration = (durationDays) =>
    parseSideQuestJson({ source: 'sidequest', version: 1, durationDays });
  assert.equal(withDuration(1).template.durationDays, 1);
  assert.equal(withDuration(90).template.durationDays, 90);
  assert.equal(withDuration(3650).template.durationDays, 3650);
  assert.equal(withDuration(3651).template.durationDays, undefined);
  assert.equal(withDuration(90.5).template.durationDays, undefined);
  assert.equal(withDuration('90').template.durationDays, undefined);
});

test('JSON: leere Aufgaben oder falscher Typ ergeben leere Liste', () => {
  assert.deepEqual(parseSideQuestJson({ source: 'sidequest', version: 1, tasks: 'a;b' }).template.tasks, []);
  assert.deepEqual(parseSideQuestJson({ source: 'sidequest', version: 1, tasks: ['', '  '] }).template.tasks, []);
});

test('JSON: in Code-Zaun eingefuegtes JSON wird erkannt', () => {
  const fenced = '```json\n' + JSON.stringify(exampleJson) + '\n```';
  const res = parseSideQuestInput(fenced);
  assert.equal(res.ok, true);
  assert.equal(res.template.title, 'Camino Francés');
});

// --- Text -----------------------------------------------------------------

test('Text: deutsches Beispiel wird erkannt', () => {
  const res = parseSideQuestInput(
    [
      'Challenge: Camino Francés',
      'Dauer: 90 Tage',
      'Tracker: Zähler, Ziel 800 km',
      'Aufgaben: Erste Etappe planen; Schuhe einlaufen',
      'Beweis: optional',
    ].join('\n'),
  );
  assert.equal(res.ok, true);
  assert.deepEqual(res.template, {
    format: 'text',
    questName: 'Camino Francés',
    title: 'Camino Francés',
    durationDays: 90,
    tracking: 'counter',
    goal: 800,
    unit: 'km',
    tasks: ['Erste Etappe planen', 'Schuhe einlaufen'],
    proof: 'optional',
  });
});

test('Text: englisches Beispiel mit eigenen Ziel-Zeilen', () => {
  const res = parseSideQuestInput(
    [
      'Title: Learn Spanish',
      'Duration: 30 days',
      'Tracker: Best',
      'Goal: 20 words',
      'Tasks: 15 min vocabulary; Listen to a podcast',
      'Proof: required',
    ].join('\n'),
  );
  assert.equal(res.ok, true);
  assert.equal(res.template.format, 'text');
  assert.equal(res.template.title, 'Learn Spanish');
  assert.equal(res.template.questName, 'Learn Spanish');
  assert.equal(res.template.durationDays, 30);
  assert.equal(res.template.tracking, 'best');
  assert.equal(res.template.goal, 20);
  assert.equal(res.template.unit, 'words');
  assert.deepEqual(res.template.tasks, ['15 min vocabulary', 'Listen to a podcast']);
  assert.equal(res.template.proof, 'required');
});

test('Text: explizite Ziel-Zeile schlaegt eingebettetes Ziel', () => {
  const res = parseSideQuestInput('Challenge: Lauf\nTracker: Zähler, Ziel 10 km\nZiel: 1.200 km');
  assert.equal(res.ok, true);
  assert.equal(res.template.tracking, 'counter');
  assert.equal(res.template.goal, 1200);
  assert.equal(res.template.unit, 'km');
});

test('Text: Tracker-Varianten deutsch und englisch', () => {
  const cases = [
    ['Tracker: Zähler', 'counter'],
    ['Tracker: Zaehler', 'counter'],
    ['Tracker: Counter', 'counter'],
    ['Tracker: Punkte', 'points'],
    ['Tracker: Points', 'points'],
    ['Tracker: Bestwert', 'best'],
    ['Tracker: Best', 'best'],
    ['Tracker: Checkliste', 'checklist'],
    ['Tracker: Checklist', 'checklist'],
  ];
  for (const [line, expected] of cases) {
    const res = parseSideQuestText(`Challenge: Test\n${line}`);
    assert.equal(res.ok, true);
    assert.equal(res.template.tracking, expected, line);
  }
});

test('Text: eingebettetes Ziel bei Bestwert, nicht bei Punkten oder Checkliste', () => {
  const best = parseSideQuestText('Challenge: Klimmzüge\nTracker: Bestwert, Ziel 15 Wdh.');
  assert.equal(best.template.goal, 15);
  assert.equal(best.template.unit, 'Wdh.');
  const points = parseSideQuestText('Challenge: Lernen\nTracker: Punkte, Ziel 500');
  assert.equal(points.template.tracking, 'points');
  assert.equal(points.template.goal, undefined);
  assert.equal(points.template.unit, undefined);
  const list = parseSideQuestText('Challenge: Ordnung\nTracker: Checkliste, 4 Aufgaben');
  assert.equal(list.template.tracking, 'checklist');
  assert.equal(list.template.goal, undefined);
});

test('Text: fehlende Felder bleiben leer und werden als fehlend gemeldet', () => {
  const res = parseSideQuestText('Challenge: Wanderung');
  assert.equal(res.ok, true);
  assert.equal(res.template.title, 'Wanderung');
  assert.deepEqual(res.template.tasks, []);
  assert.equal(res.template.durationDays, undefined);
  assert.equal(res.template.tracking, undefined);
  assert.deepEqual(missingSideQuestFields(res.template), [
    'durationDays',
    'tracking',
    'goal',
    'unit',
    'tasks',
    'proof',
  ]);
});

test('Text: fehlende Pflichtfelder je Tracker-Art', () => {
  assert.deepEqual(
    missingSideQuestFields({
      title: 'X',
      durationDays: 10,
      tracking: 'checklist',
      tasks: ['a'],
      proof: 'none',
    }),
    [],
  );
  assert.deepEqual(
    missingSideQuestFields({
      title: 'X',
      durationDays: 10,
      tracking: 'points',
      tasks: [],
      proof: 'optional',
    }),
    ['tasks'],
  );
  assert.deepEqual(
    missingSideQuestFields({
      title: 'X',
      durationDays: 10,
      tracking: 'counter',
      goal: 5,
      unit: '',
      tasks: ['a'],
      proof: 'optional',
    }),
    ['unit'],
  );
});

test('Text: nur unbekannte Zeilen ergeben einen Fehler', () => {
  for (const input of ['Hallo Welt', 'Irgendwas: anderes\nNoch was', '']) {
    const res = parseSideQuestInput(input);
    assert.equal(res.ok, false);
    assert.ok(res.error === 'unrecognized' || res.error === 'empty');
  }
  assert.equal(parseSideQuestInput('Hallo Welt').error, 'unrecognized');
  assert.equal(parseSideQuestInput('   ').error, 'empty');
});

test('Text: erkannte Zeile mit leerem Wert ist kein Fehler', () => {
  const res = parseSideQuestText('Challenge:\nUnbekannt: x');
  assert.equal(res.ok, true);
  assert.equal(res.template.title, undefined);
  assert.equal(missingSideQuestFields(res.template).includes('title'), true);
});

test('Text: Aufzaehlung, Fettschrift und Grossschreibung werden toleriert', () => {
  const res = parseSideQuestText(
    ['- **Challenge:** Camino', '**DAUER**: 5 Tage', '• Aufgaben: A; B;'].join('\n'),
  );
  assert.equal(res.ok, true);
  assert.equal(res.template.title, 'Camino');
  assert.equal(res.template.durationDays, 5);
  assert.deepEqual(res.template.tasks, ['A', 'B']);
});

test('Text: Beweis-Varianten', () => {
  const expected = [
    ['Beweis: keiner', 'none'],
    ['Proof: none', 'none'],
    ['Beweis: ohne', 'none'],
    ['Beweis: Pflicht', 'required'],
    ['Proof: required', 'required'],
    ['Beweis: Optional', 'optional'],
    ['Proof: optional', 'optional'],
    ['Beweis: vielleicht', undefined],
  ];
  for (const [line, proof] of expected) {
    const res = parseSideQuestText(`Challenge: Test\n${line}`);
    assert.equal(res.ok, true);
    assert.equal(res.template.proof, proof, line);
  }
});

test('Text: Dauer nur als ganze Tage', () => {
  assert.equal(parseSideQuestText('Challenge: X\nDauer: 1 Tag').template.durationDays, 1);
  assert.equal(parseSideQuestText('Challenge: X\nDuration: 90 days').template.durationDays, 90);
  assert.equal(parseSideQuestText('Challenge: X\nDauer: bald').template.durationDays, undefined);
  assert.equal(parseSideQuestText('Challenge: X\nDauer: 1,5 Tage').template.durationDays, undefined);
  assert.equal(parseSideQuestText('Challenge: X\nDauer: 4000 Tage').template.durationDays, undefined);
});

test('Text: Zahlen mit Tausenderpunkt und Komma', () => {
  assert.equal(parseSideQuestNumber('1.200'), 1200);
  assert.equal(parseSideQuestNumber('1,5'), 1.5);
  assert.equal(parseSideQuestNumber('1,200'), 1200);
  assert.equal(parseSideQuestNumber('800'), 800);
  assert.equal(parseSideQuestNumber('0'), undefined);
  assert.equal(parseSideQuestNumber('viele'), undefined);
});

test('Text: in Code-Zaun eingefuegter Text wird erkannt', () => {
  const res = parseSideQuestInput('```\nChallenge: Test\nDauer: 7 Tage\n```');
  assert.equal(res.ok, true);
  assert.equal(res.template.title, 'Test');
  assert.equal(res.template.durationDays, 7);
});

// --- Direktlink -----------------------------------------------------------

test('Link: gueltiges Base64-JSON wird erkannt', () => {
  const payload = { ...exampleJson, title: 'Café 🏔️ Camino' };
  const res = parseSideQuestLink(b64(payload));
  assert.equal(res.ok, true);
  assert.equal(res.template.title, 'Café 🏔️ Camino');
  assert.equal(res.template.questName, 'Café 🏔️ Camino');
  assert.equal(res.template.questId, 'camino-francés');
  assert.equal(res.template.format, 'json');
});

test('Link: URL-sicheres Base64 ohne Auffuellung wird erkannt', () => {
  const payload = { ...exampleJson, title: 'Prüfung > 100 %' };
  const res = parseSideQuestLink(b64Url(payload));
  assert.equal(res.ok, true);
  assert.equal(res.template.title, 'Prüfung > 100 %');
});

test('Link: kaputter oder fremder Inhalt liefert link-invalid', () => {
  const cases = [
    '',
    '   ',
    '%%%',
    'A',
    'AAAA',
    Buffer.from('kein json', 'utf8').toString('base64'),
    Buffer.from('"nur ein string"', 'utf8').toString('base64'),
    Buffer.from('[1,2]', 'utf8').toString('base64'),
    Buffer.from('{"source":"sidequest"', 'utf8').toString('base64'),
  ];
  for (const data of cases) {
    const res = parseSideQuestLink(data);
    assert.equal(res.ok, false, data);
    assert.equal(res.error, 'link-invalid', data);
  }
});

test('Link: fremde Quelle und falsche Version werden benannt', () => {
  assert.equal(parseSideQuestLink(b64({ source: 'other', version: 1 })).error, 'not-sidequest');
  assert.equal(parseSideQuestLink(b64({ source: 'sidequest', version: 2 })).error, 'version');
});

test('Base64: UTF-8 und Fehlerfaelle', () => {
  assert.equal(decodeBase64Utf8('SGVsbG8='), 'Hello');
  assert.equal(decodeBase64Utf8('SGVsbG8'), 'Hello');
  assert.equal(decodeBase64Utf8('Q2Fmw6k='), 'Café');
  assert.equal(decodeBase64Utf8(''), null);
  assert.equal(decodeBase64Utf8('%%%'), null);
  assert.equal(decodeBase64Utf8('A'), null);
  assert.equal(decodeBase64Utf8('//79'), null);
});

// --- Abbildung auf Duell --------------------------------------------------

test('Abbildung: counter, points, best und checklist', () => {
  assert.deepEqual(
    sideQuestChallengeFields({ tracking: 'counter', goal: 800, unit: ' km ', proof: 'optional' }),
    { type: 'custom', tracking: 'sum', unit: 'km', higherWins: true, proof: 'optional', target: 800 },
  );
  const points = sideQuestChallengeFields({ tracking: 'points', goal: 500, unit: 'Pkt', proof: 'none' });
  assert.deepEqual(points, { type: 'points', tracking: 'sum', unit: '', higherWins: true, proof: 'none' });
  assert.equal('target' in points, false);
  assert.deepEqual(
    sideQuestChallengeFields({ tracking: 'best', goal: 15, unit: 'Wdh.', proof: 'required' }),
    { type: 'custom', tracking: 'best', unit: 'Wdh.', higherWins: true, proof: 'required', target: 15 },
  );
  const list = sideQuestChallengeFields({ tracking: 'checklist', goal: 9, unit: 'x', proof: 'none' });
  assert.deepEqual(list, { type: 'custom', tracking: 'checklist', unit: '', higherWins: true, proof: 'none' });
  assert.equal('target' in list, false);
});

test('Abbildung: Beweis fehlt ergibt none', () => {
  const fields = sideQuestChallengeFields({ tracking: 'counter', goal: 10, unit: 'km' });
  assert.equal(fields.proof, 'none');
});
