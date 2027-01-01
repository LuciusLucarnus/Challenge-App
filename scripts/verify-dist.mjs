#!/usr/bin/env node
// Checks that a web export is complete: every script, stylesheet and route
// chunk referenced by index.html or the bundles exists in dist/ and is not
// empty. Exits 1 when something is missing, so a broken export cannot pass.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const root = resolve(process.cwd(), 'dist');
const problems = [];

function fail(message) {
  problems.push(message);
}

function checkFile(rel) {
  const file = join(root, rel);
  if (!existsSync(file)) {
    fail(`missing file: ${rel}`);
    return false;
  }
  const size = statSync(file).size;
  if (size === 0) {
    fail(`empty file: ${rel}`);
    return false;
  }
  return true;
}

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const indexPath = join(root, 'index.html');
if (!existsSync(indexPath)) {
  console.error('verify-dist: dist/index.html is missing. Run the export first.');
  process.exit(1);
}
const html = readFileSync(indexPath, 'utf8');
if (!html.includes('<div id="root">')) fail('index.html has no root element');

// 1) Everything index.html links to (scripts, favicon, styles) must exist.
const refs = new Set();
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const ref = match[1];
  if (!ref.startsWith('/') || ref.startsWith('//')) continue;
  refs.add(ref.replace(/[?#].*$/, '').replace(/^\//, ''));
}
const scriptRefs = [...refs].filter((r) => r.endsWith('.js'));
if (scriptRefs.length === 0) fail('index.html references no JavaScript bundles');
for (const ref of refs) checkFile(ref);

// 2) Bundles loaded later (route chunks) are named inside the JS files.
const bundleDir = join(root, '_expo/static/js/web');
const bundles = existsSync(bundleDir) ? readdirSync(bundleDir).filter((f) => f.endsWith('.js')) : [];
if (bundles.length === 0) fail('no JS bundles found under _expo/static/js/web');

const chunkRefs = new Set();
for (const bundle of bundles) {
  const full = join(bundleDir, bundle);
  const text = readFileSync(full, 'utf8');
  if (text.length === 0) fail(`empty bundle: ${bundle}`);
  for (const match of text.matchAll(/_expo\/static\/js\/web\/([A-Za-z0-9_.\-[\]]+\.js)/g)) {
    chunkRefs.add(match[1]);
  }
}
for (const chunk of chunkRefs) {
  if (!bundles.includes(chunk)) fail(`missing route chunk: _expo/static/js/web/${chunk}`);
}

// 3) Round 9 feature markers: the bundles must ship the new screens and copy.
const allText = bundles.map((b) => readFileSync(join(bundleDir, b), 'utf8')).join('\n');
// Bundlers escape non-ASCII letters as \\xNN or \\uNNNN; decode them so the
// markers can be written as plain German text.
const decodedText = allText
  .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const featureMarkers = [
  ['storage key', 'duell.state.v1'],
  ['backup envelope', 'duell-backup'],
  ['tracker line range', 'Wert pro Tag'],
  ['tracker averages', '\u00d8 30 Tage'],
  ['checklist rate', 'Erf\u00fcllungsquote'],
  ['monthly review DE', 'Monatsr\u00fcckblick'],
  ['monthly review EN', 'Monthly review'],
  ['review share', 'Als Text teilen'],
  ['archive action', 'Ins Archiv verschieben'],
  ['archive restore', 'Zur\u00fcckholen'],
  ['archive icon', 'archive-outline'],
  ['backup merge', 'Zusammenf\u00fchren'],
  ['backup preview lives', 'mit Leben'],
  ['reminder per challenge', 'T\u00e4gliche Erinnerung'],
  // Round 10
  ['template catalog', 'Social-Media-Pause'],
  ['template area order', 'Wohnung entr\u00fcmpeln'],
  ['template area learning', 'Lernplan mit Punkten'],
  ['template area social', 'Freunde nicht vergessen'],
  ['template category savings', 'Geld sparen'],
  ['template category detox', 'Digital Detox'],
  ['series comeback', 'Comeback-Versuch'],
  ['series chart legend', 'Balken: Serie in Tagen'],
  ['weekly review link', 'Wochenr\u00fcckblick \u00f6ffnen'],
  ['weekly reminder next', 'N\u00e4chste Erinnerung'],
  ['weekly notification best', 'Beste Challenge'],
  ['weekly notification series', 'L\u00e4ngste Serie'],
  ['backup schema version', 'Schemaversion'],
  ['backup older format', '\u00e4lteres Format'],
  // Round 11
  ['sidequest import entry', 'Aus SideQuest \u00fcbernehmen'],
  ['sidequest paste button', 'Aus Zwischenablage einf\u00fcgen'],
  ['sidequest file picker', 'Datei w\u00e4hlen'],
  ['sidequest draft action', 'Als Entwurf speichern'],
  ['sidequest missing badge', 'fehlt noch'],
  ['sidequest origin tag', 'Von SideQuest'],
  ['sidequest my templates', 'Meine Vorlagen'],
  ['sidequest link error', 'Der Link enth\u00e4lt keine g\u00fcltige SideQuest-Vorlage'],
  ['sidequest version error', 'Duell unterst\u00fctzt Version 1'],
  ['sidequest source error', 'Das Feld source muss'],
  ['sidequest preview source', 'Von SideQuest \u00b7 JSON'],
  ['sidequest draft saved', 'Entwurf gespeichert'],
  // Round 12
  ['secret language title', 'Geheimsprache 2027'],
  ['secret language rule', 'Wer ein Wort vergisst, bestellt sein Essen in der Sprache.'],
  ['secret language learned', 'Heute gelernt'],
  ['secret language review', 'W\u00f6rter wiederholen'],
  ['secret language quiz', 'Bedeutung raten'],
  ['secret language calendar', 'Verpasste Tage holen nichts nach'],
  ['secret language share', 'Zeig deinen Tag, ohne das Wort zu verraten.'],
  ['secret language group', 'Alle in der Gruppe sehen jeden Tag dasselbe Wort.'],
  ['secret language reset', 'Geheimsprache zur\u00fccksetzen?'],
  ['secret language switch', 'Sprache wechseln?'],
  ['secret language growing', 'Liste w\u00e4chst'],
  ['secret language start', 'Geheimsprache starten'],
  // Round 13
  ['daily clip switch', 'T\u00e4glich 10 Sekunden Video'],
  ['daily clip template name', '10 Sekunden am Tag'],
  ['daily clip template subtitle', 'Dein Jahr als Film'],
  ['daily clip film play', 'Film abspielen'],
  ['daily clip film end', 'Film zu Ende'],
  ['daily clip capture limit', 'H\u00f6chstens 10 Sekunden'],
  ['daily clip gap note', 'Tage ohne Clip'],
  ['daily clip too long', 'l\u00e4nger als 10 Sekunden'],
  ['daily clip day counter', 'Tag {day} von {total}'],
  ['daily clip backup line', 'Tagesclips: {n}'],
  // Round 14
  ['film price notice', 'Am Ende des Jahres ist der Film in 720p gratis. Sch\u00e4rfere Versionen sind ein einmaliges Upgrade.'],
  ['film price notice EN', 'At the end of the year the film is free in 720p. Sharper versions are a one-time upgrade.'],
  ['film tier free', '720p ist f\u00fcr immer gratis'],
  ['film tier 1440p', '1440p'],
  ['film tier once', 'Einmalig f\u00fcr diesen Film. Kein Abo.'],
  ['film upscale notice', 'hochgerechnet und sieht nicht sch\u00e4rfer aus als dein Quellmaterial'],
  ['film export native', 'Auf dem Handy spielst du den Film ab und teilst einzelne Clips.'],
  ['wrapped badge', 'Challenge Wrapped'],
  ['wrapped achieved days', 'Geschaffte Tage'],
  ['wrapped number of the year', 'Deine Zahl des Jahres'],
  ['wrapped milestone', 'Gr\u00f6\u00dfter Meilenstein'],
  ['wrapped clips label', 'Clips im Film'],
  ['wrapped premium', 'Wrapped Premium'],
  ['wrapped own photos', 'Bis zu 3 Fotos. Sie bleiben auf diesem Ger\u00e4t.'],
  ['paywall demo note', 'Echte Zahlungen sind noch nicht angeschlossen'],
  ['paywall buy', 'Kauf simulieren'],
  ['paywall no subscription', 'Einmalig \u00b7 kein Abo'],
  ['test purchases toggle', 'Alles freigeschaltet'],
  ['test purchases reset', 'K\u00e4ufe zur\u00fccksetzen'],
  // Round 15
  ['daily clip record today', 'Heute aufnehmen'],
  ['daily clip recorded today', 'Heute aufgenommen'],
  ['daily clip start today', 'Heute starten'],
  ['daily clip catch up', 'Vergangene Tage nachholen'],
  ['daily clip catch up day', 'Tag {day} · {date}'],
  ['clip camera start web', 'Kamera starten'],
  ['clip camera blocked', 'Die Kamera ist hier gesperrt'],
  ['clip camera unavailable', 'Keine Kamera verf\u00fcgbar'],
  ['clip device camera fallback', 'Mit Kamera aufnehmen'],
];
for (const [name, marker] of featureMarkers) {
  if (!decodedText.includes(marker)) fail(`bundle is missing feature marker: ${name} (${marker})`);
}
for (const route of ['archive.tsx', 'weekly.tsx', 'import.tsx', 'language/index.tsx', 'language/new.tsx', 'film/[id].tsx', 'wrapped/[id].tsx', 'paywall.tsx']) {
  if (!existsSync(resolve(process.cwd(), 'src/app', route))) fail(`missing route file: src/app/${route}`);
}

// 3a) Round 11: SideQuest docs and parser must ship with the app.
const docsPath = resolve(process.cwd(), 'docs/sidequest-format.md');
if (!existsSync(docsPath)) {
  fail('missing SideQuest format docs: docs/sidequest-format.md');
} else {
  const docsText = readFileSync(docsPath, 'utf8');
  for (const [name, marker] of [
    ['JSON source', '"source": "sidequest"'],
    ['JSON version', '"version": 1'],
    ['text tracker line', 'Tracker: Z\u00e4hler, Ziel 800 km'],
    ['direct link scheme', 'challengeapp://import?data='],
    ['web import route', '/import?data='],
  ]) {
    if (!docsText.includes(marker)) fail(`docs/sidequest-format.md is missing ${name} (${marker})`);
  }
}
if (!existsSync(resolve(process.cwd(), 'src/lib/sidequest.ts'))) {
  fail('missing SideQuest parser: src/lib/sidequest.ts');
}

// 3b) Round 10: at least 20 templates in six areas. Round 13: 27 templates
// in seven areas including film, schema version 11.
const templatesSrc = readFileSync(resolve(process.cwd(), 'src/lib/templates.ts'), 'utf8');
const countOf = (re) => (templatesSrc.match(re) ?? []).length;
const templateCount = countOf(/\n    category: '(film|fitness|learning|order|savings|social|detox)'/g);
if (templateCount < 27) {
  fail(`template catalog has only ${templateCount} templates (need at least 27)`);
}
for (const category of ['film', 'fitness', 'learning', 'order', 'savings', 'social', 'detox']) {
  if (!templatesSrc.includes(`category: '${category}'`)) {
    fail(`template catalog has no ${category} template`);
  }
}
for (const [field, re] of [
  ['tracking', /\n    tracking: '(sum|best|checklist)'/g],
  ['proof', /\n    proof: '(none|optional|required)'/g],
  ['duration', /\n    durationDays: \d+/g],
]) {
  const filled = countOf(re);
  if (filled < templateCount) {
    fail(`templates do not all set a ${field} (${filled} of ${templateCount})`);
  }
}
const stateSrc = readFileSync(resolve(process.cwd(), 'src/lib/state.ts'), 'utf8');
if (!/STATE_VERSION = 12\b/.test(stateSrc)) {
  fail('backup schema version is not 12 (STATE_VERSION)');
}
const typesSrc = readFileSync(resolve(process.cwd(), 'src/lib/types.ts'), 'utf8');
if (!typesSrc.includes('drafts: DraftTemplate[]')) {
  fail('app state is missing the drafts field');
}
if (!typesSrc.includes('dailyClip?: boolean')) {
  fail('challenge is missing the dailyClip field');
}
if (!typesSrc.includes('clipCounts?: boolean')) {
  fail('challenge is missing the clipCounts field');
}
if (!typesSrc.includes('clip?: boolean')) {
  fail('log is missing the clip field');
}
if (!existsSync(resolve(process.cwd(), 'src/lib/clips.ts'))) {
  fail('missing daily clip module: src/lib/clips.ts');
}
if (!typesSrc.includes('origin?: ChallengeOrigin')) {
  fail('challenge is missing the origin field');
}
if (!typesSrc.includes('language?: LanguageCourse')) {
  fail('app state is missing the secret language field');
}

// 3d) Round 14: film tiers, purchases, Wrapped and clip resolution.
if (!typesSrc.includes('filmTiers?: Record<string, FilmTier[]>')) {
  fail('purchases are missing the film tier field');
}
if (!typesSrc.includes('wrapped?: string[]')) fail('purchases are missing the wrapped field');
if (!typesSrc.includes('testAll?: boolean')) fail('purchases are missing the test switch');
if (!typesSrc.includes('wrappedLooks?: Record<string, WrappedLook>')) {
  fail('app state is missing the wrapped looks field');
}
if (!typesSrc.includes('clipWidth?: number') || !typesSrc.includes('clipHeight?: number')) {
  fail('log is missing the clip resolution fields');
}
for (const file of ['purchases.ts', 'wrapped.ts', 'filmExport.ts']) {
  if (!existsSync(resolve(process.cwd(), 'src/lib', file))) fail(`missing R14 module: src/lib/${file}`);
}
const purchasesSrc = readFileSync(resolve(process.cwd(), 'src/lib/purchases.ts'), 'utf8');
for (const [name, marker] of [
  ['720p price 0', "id: '720p', label: '720p', priceUsd: 0"],
  ['1080p price 5', "id: '1080p', label: '1080p', priceUsd: 5"],
  ['1440p price 10', "id: '1440p', label: '1440p', priceUsd: 10"],
  ['4k price 20', "id: '4k', label: '4K', priceUsd: 20"],
  ['wrapped price 3', 'WRAPPED_PRICE_USD = 3'],
]) {
  if (!purchasesSrc.includes(marker)) fail(`purchases.ts has the wrong ${name}`);
}
if (/subscription|stripe|revenuecat/i.test(purchasesSrc)) {
  fail('purchases.ts must not contain real payments or subscriptions');
}

// 3c) Round 12: fixed secret word lists for English and Spanish, day 1 = Hello/Hola.
const languagePath = resolve(process.cwd(), 'src/lib/language.ts');
if (!existsSync(languagePath)) {
  fail('missing secret language module: src/lib/language.ts');
} else {
  const languageSrc = readFileSync(languagePath, 'utf8');
  const wordEntries = (languageSrc.match(/\{ word: '/g) ?? []).length;
  if (wordEntries < 120) {
    fail(`secret word lists have only ${wordEntries} entries (need at least 60 per language)`);
  }
  if (!languageSrc.includes("word: 'Hello'")) fail('English list is missing day 1 (Hello)');
  if (!languageSrc.includes("word: 'Hola'")) fail('Spanish list is missing day 1 (Hola)');
  if (!/COURSE_DAYS = 365\b/.test(languageSrc)) fail('secret language course is not 365 days');
}

// 3e) Round 15: the capture path must ship with its state logic and fallbacks.
const clipsSrc = readFileSync(resolve(process.cwd(), 'src/lib/clips.ts'), 'utf8');
for (const [name, marker] of [
  ['capture status', 'export function clipCaptureStatus'],
  ['capture message', 'export function clipCaptureMessageKey'],
  ['catch-up start', 'export function withClipStartToday'],
  ['catch-up list', 'export function clipCatchupDays'],
]) {
  if (!clipsSrc.includes(marker)) fail(`clips.ts is missing ${name} (${marker})`);
}
const filmTemplatesSrc = readFileSync(resolve(process.cwd(), 'src/lib/templates.ts'), 'utf8');
const filmTemplate = filmTemplatesSrc.slice(filmTemplatesSrc.indexOf("id: 'ten-seconds'"), filmTemplatesSrc.indexOf("id: 'gym'"));
if (filmTemplate.includes('startJanuary1: true')) {
  fail('the film template must start today, not on a fixed 1 January');
}
if (!existsSync(resolve(process.cwd(), 'plugins/withCameraFeature.js'))) {
  fail('missing Android camera feature config plugin: plugins/withCameraFeature.js');
}

// 3f) Round 16: the escalation template ships with its goal and knock-out logic.
const escalationSrc = readFileSync(resolve(process.cwd(), 'src/lib/escalation.ts'), 'utf8');
for (const [name, marker] of [
  ['goal calculation', 'export function escalationGoal'],
  ['plan preview', 'export function escalationPlan'],
  ['knock-out outcome', 'export function escalationOutcome'],
  ['streak', 'export function escalationStreak'],
]) {
  if (!escalationSrc.includes(marker)) fail(`escalation.ts is missing ${name} (${marker})`);
}
const escIndex = filmTemplatesSrc.indexOf("id: 'escalation'");
const gymIndex = filmTemplatesSrc.indexOf("id: 'gym'");
if (escIndex < 0 || gymIndex < 0 || escIndex > gymIndex) {
  fail('templates.ts is missing the escalation template before gym');
}
const escTemplate = filmTemplatesSrc.slice(escIndex, gymIndex);
for (const [name, marker] of [
  ['sport', 'sport:'],
  ['start', 'start:'],
  ['step', "kind: 'step'"],
  ['cap', 'cap:'],
  ['optional proof', "proof: 'optional'"],
]) {
  if (!escTemplate.includes(marker)) fail(`escalation template is missing ${name} (${marker})`);
}
if (escTemplate.includes('startJanuary1: true')) {
  fail('the escalation template must start today, not on a fixed 1 January');
}

// 4) Local reminders need the expo-notifications plugin and dependency.
const appJson = JSON.parse(readFileSync(resolve(process.cwd(), 'app.json'), 'utf8'));
const plugins = appJson.expo?.plugins ?? [];
const hasNotificationsPlugin = plugins.some(
  (p) => p === 'expo-notifications' || (Array.isArray(p) && p[0] === 'expo-notifications'),
);
if (!hasNotificationsPlugin) fail('app.json is missing the expo-notifications plugin');
const hasCameraPlugin = plugins.some(
  (p) => p === 'expo-camera' || (Array.isArray(p) && p[0] === 'expo-camera'),
);
if (!hasCameraPlugin) fail('app.json is missing the expo-camera plugin');
const scheme = appJson.expo?.scheme;
const schemes = Array.isArray(scheme) ? scheme : [scheme];
if (!schemes.includes('challengeapp')) fail('app.json is missing the challengeapp URL scheme');
if (!schemes.includes('duell')) fail('app.json lost the duell URL scheme');
const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
if (!pkg.dependencies?.['expo-notifications']) fail('package.json is missing expo-notifications');
if (!pkg.dependencies?.['expo-clipboard']) fail('package.json is missing expo-clipboard');
if (!pkg.dependencies?.['expo-camera']) fail('package.json is missing expo-camera');
if (!pkg.scripts?.test) fail('package.json is missing the test script');
if (!String(pkg.scripts?.check ?? '').includes('npm test')) {
  fail('npm run check does not run the tests');
}

// 5) Summary.
const allFiles = walk(root);
const assets = allFiles.filter((f) => {
  const rel = relative(root, f).split(sep);
  return rel[0] === 'assets';
});
const totalBytes = allFiles.reduce((n, f) => n + statSync(f).size, 0);

if (problems.length > 0) {
  console.error(`verify-dist: FAILED (${problems.length} problem${problems.length === 1 ? '' : 's'})`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

console.log(
  `verify-dist: OK — index.html + ${scriptRefs.length} entry scripts, ${bundles.length} JS bundles ` +
    `(${chunkRefs.size} chunk references checked), ${featureMarkers.length} feature markers, ` +
    `${templateCount} templates, ${assets.length} asset files, ` +
    `${(totalBytes / 1024 / 1024).toFixed(2)} MB total in dist/`,
);
