import type {
  ChallengeType,
  ProofLevel,
  SideQuestTracking,
  TrackingKind,
} from './types';

/**
 * Handover format between SideQuest and Duell.
 *
 * SideQuest sends either JSON or readable "Key: Value" text, and can open
 * the import screen with base64 JSON in the link. This module is pure so the
 * same parser runs on web, native and in the Node tests. It only uses type
 * imports at runtime, so Node can import the TypeScript file directly.
 */

export const SIDEQUEST_SOURCE = 'sidequest';
export const SIDEQUEST_VERSION = 1;
export const MAX_IMPORT_DURATION_DAYS = 3650;

export const SIDEQUEST_TRACKINGS: SideQuestTracking[] = [
  'counter',
  'points',
  'best',
  'checklist',
];

export const SIDEQUEST_PROOFS: ProofLevel[] = ['none', 'optional', 'required'];

export interface SideQuestTemplate {
  /** Whether the input was JSON or copied text lines. */
  format: 'json' | 'text';
  /** SideQuest quest id. JSON only. */
  questId?: string;
  /** Quest name as sent by SideQuest. Kept even if the user renames it. */
  questName?: string;
  title?: string;
  durationDays?: number;
  tracking?: SideQuestTracking;
  goal?: number;
  unit?: string;
  tasks: string[];
  proof?: ProofLevel;
}

export type SideQuestError =
  | 'empty'
  | 'invalid-json'
  | 'not-sidequest'
  | 'version'
  | 'unrecognized'
  | 'link-invalid';

export type SideQuestParseResult =
  | { ok: true; template: SideQuestTemplate }
  | { ok: false; error: SideQuestError };

export type SideQuestField =
  | 'title'
  | 'durationDays'
  | 'tracking'
  | 'goal'
  | 'unit'
  | 'tasks'
  | 'proof';

export type SideQuestInput = {
  title?: string;
  durationDays?: number;
  tracking?: SideQuestTracking;
  goal?: number;
  unit?: string;
  tasks: string[];
  proof?: ProofLevel;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function isTracking(value: string): value is SideQuestTracking {
  return value === 'counter' || value === 'points' || value === 'best' || value === 'checklist';
}

function isProof(value: string): value is ProofLevel {
  return value === 'none' || value === 'optional' || value === 'required';
}

function stripCodeFence(input: string): string {
  const text = input.trim();
  if (!text.startsWith('```')) return text;
  return text
    .replace(/^```[A-Za-z0-9_-]*[ \t]*\r?\n?/, '')
    .replace(/\r?\n?```\s*$/, '')
    .trim();
}

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------

/** Validates an already parsed JSON value against the SideQuest format. */
export function parseSideQuestJson(raw: unknown): SideQuestParseResult {
  if (!isRecord(raw)) return { ok: false, error: 'not-sidequest' };
  if (raw.source !== SIDEQUEST_SOURCE) return { ok: false, error: 'not-sidequest' };
  if (raw.version !== SIDEQUEST_VERSION) return { ok: false, error: 'version' };

  const template: SideQuestTemplate = { format: 'json', tasks: [] };
  const questId = cleanText(raw.questId);
  if (questId) template.questId = questId;
  const title = cleanText(raw.title);
  if (title) {
    template.title = title;
    template.questName = title;
  }
  if (
    typeof raw.durationDays === 'number' &&
    Number.isInteger(raw.durationDays) &&
    raw.durationDays >= 1 &&
    raw.durationDays <= MAX_IMPORT_DURATION_DAYS
  ) {
    template.durationDays = raw.durationDays;
  }
  if (typeof raw.tracking === 'string' && isTracking(raw.tracking)) {
    template.tracking = raw.tracking;
  }
  if (typeof raw.goal === 'number' && Number.isFinite(raw.goal) && raw.goal > 0) {
    template.goal = raw.goal;
  }
  const unit = cleanText(raw.unit);
  if (unit) template.unit = unit;
  if (Array.isArray(raw.tasks)) {
    template.tasks = raw.tasks
      .map((item) => cleanText(item))
      .filter((item) => item.length > 0);
  }
  if (typeof raw.proof === 'string' && isProof(raw.proof)) {
    template.proof = raw.proof;
  }
  // Everything else, including language and unknown fields, is ignored.
  return { ok: true, template };
}

export function parseSideQuestJsonText(text: string): SideQuestParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'invalid-json' };
  }
  return parseSideQuestJson(raw);
}

// ---------------------------------------------------------------------------
// Readable text lines
// ---------------------------------------------------------------------------

type TextKey = 'title' | 'duration' | 'tracker' | 'goal' | 'tasks' | 'proof';

const TEXT_KEYS: Record<string, TextKey> = {
  challenge: 'title',
  title: 'title',
  dauer: 'duration',
  duration: 'duration',
  tracker: 'tracker',
  ziel: 'goal',
  goal: 'goal',
  aufgaben: 'tasks',
  tasks: 'tasks',
  beweis: 'proof',
  proof: 'proof',
};

const TRACKER_WORDS: { tracking: SideQuestTracking; re: RegExp }[] = [
  { tracking: 'checklist', re: /\b(checkliste|checklist)\b/i },
  { tracking: 'counter', re: /\b(zähler|zaehler|counter|summe)\b/i },
  { tracking: 'best', re: /\b(bestwert|best|rekord)\b/i },
  { tracking: 'points', re: /\b(punkte|points?|punkt)\b/i },
];

/** Parses "800", "1.200" and "1,5" as a positive number. */
export function parseSideQuestNumber(value: string): number | undefined {
  let s = value.trim().replace(/\s+/g, '');
  if (!s) return undefined;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  else if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
  else if (/^\d+,\d+$/.test(s)) s = s.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** Parses whole days in the allowed range. Fractional values stay missing. */
export function parseSideQuestDuration(value: string): number | undefined {
  const match = value.match(/\d[\d.,]*/);
  if (!match) return undefined;
  const token = match[0].replace(/[.,]+$/, '');
  if (!/^\d+$/.test(token)) return undefined;
  const n = Number(token);
  return Number.isInteger(n) && n >= 1 && n <= MAX_IMPORT_DURATION_DAYS ? n : undefined;
}

function parseGoalValue(value: string): { number?: number; unit?: string } {
  const match = value.match(/\d[\d.,]*/);
  if (!match || match.index === undefined) return {};
  const token = match[0].replace(/[.,]+$/, '');
  const number = parseSideQuestNumber(token);
  if (number === undefined) return {};
  let rest = value.slice(match.index + match[0].length);
  rest = rest.split(/[;,|(]/)[0].replace(/\)/g, '').replace(/\s+/g, ' ').trim();
  rest = rest.replace(/^[./:-]+\s*/, '').trim();
  const unit = rest.length > 0 && rest.length <= 24 ? rest : undefined;
  return { number, unit };
}

function parseTrackerValue(value: string): {
  tracking?: SideQuestTracking;
  goal?: number;
  unit?: string;
} {
  let found: { tracking: SideQuestTracking; index: number; length: number } | null = null;
  for (const { tracking, re } of TRACKER_WORDS) {
    const match = re.exec(value);
    if (match && (found === null || match.index < found.index)) {
      found = { tracking, index: match.index, length: match[0].length };
    }
  }
  if (!found) return {};
  // Only counters and best values carry a target and unit.
  if (found.tracking !== 'counter' && found.tracking !== 'best') {
    return { tracking: found.tracking };
  }
  const rest = parseGoalValue(value.slice(found.index + found.length));
  return { tracking: found.tracking, goal: rest.number, unit: rest.unit };
}

function parseProofValue(value: string): ProofLevel | undefined {
  const v = value.toLowerCase();
  if (/\b(kein|keine|keiner|keines|ohne|none|no)\b/.test(v)) return 'none';
  if (/\b(pflicht|pflichtbeweis|erforderlich|required|mandatory)\b/.test(v)) {
    return 'required';
  }
  if (/\b(optional|freiwillig)\b/.test(v)) return 'optional';
  return undefined;
}

function cleanKey(raw: string): string {
  return raw.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Reads readable "Key: Value" lines in German or English. */
export function parseSideQuestText(text: string): SideQuestParseResult {
  let title: string | undefined;
  let days: number | undefined;
  let tracker: SideQuestTracking | undefined;
  let embeddedGoal: number | undefined;
  let embeddedUnit: string | undefined;
  let lineGoal: number | undefined;
  let lineUnit: string | undefined;
  let tasks: string[] | undefined;
  let proof: ProofLevel | undefined;
  let recognized = 0;

  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    line = line.replace(/^[-•]\s+/, '').replace(/^\*\s+/, '');
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = TEXT_KEYS[cleanKey(line.slice(0, colon))];
    if (!key) continue;
    recognized += 1;
    const value = line
      .slice(colon + 1)
      .replace(/^(\*\*|__)\s*/, '')
      .replace(/\s*(\*\*|__)$/, '')
      .trim();

    if (key === 'title') {
      const clean = cleanText(value);
      if (clean) title = clean;
    } else if (key === 'duration') {
      days = parseSideQuestDuration(value);
    } else if (key === 'tracker') {
      const parsed = parseTrackerValue(value);
      if (parsed.tracking) {
        tracker = parsed.tracking;
        embeddedGoal = parsed.goal;
        embeddedUnit = parsed.unit;
      }
    } else if (key === 'goal') {
      const parsed = parseGoalValue(value);
      if (parsed.number !== undefined) {
        lineGoal = parsed.number;
        lineUnit = parsed.unit;
      }
    } else if (key === 'tasks') {
      tasks = value
        .split(';')
        .map((item) => cleanText(item))
        .filter((item) => item.length > 0);
    } else if (key === 'proof') {
      const parsed = parseProofValue(value);
      if (parsed) proof = parsed;
    }
  }

  if (recognized === 0) return { ok: false, error: 'unrecognized' };

  const template: SideQuestTemplate = { format: 'text', tasks: tasks ?? [] };
  if (title) {
    template.title = title;
    template.questName = title;
  }
  if (days !== undefined) template.durationDays = days;
  if (tracker !== undefined) template.tracking = tracker;
  const usesGoal = tracker === undefined || tracker === 'counter' || tracker === 'best';
  if (usesGoal) {
    const goal = lineGoal ?? embeddedGoal;
    if (goal !== undefined) template.goal = goal;
    const unit = lineUnit ?? embeddedUnit;
    if (unit) template.unit = unit;
  }
  if (proof) template.proof = proof;
  return { ok: true, template };
}

// ---------------------------------------------------------------------------
// One entry point for pasted text, JSON and files
// ---------------------------------------------------------------------------

export function parseSideQuestInput(input: string): SideQuestParseResult {
  const text = stripCodeFence(input);
  if (!text) return { ok: false, error: 'empty' };
  if (text.startsWith('{') || text.startsWith('[')) {
    return parseSideQuestJsonText(text);
  }
  return parseSideQuestText(text);
}

// ---------------------------------------------------------------------------
// Direct link: base64 encoded JSON
// ---------------------------------------------------------------------------

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Decodes standard or URL-safe base64 as UTF-8. Returns null when invalid. */
export function decodeBase64Utf8(input: string): string | null {
  let s = input.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  s = s.replace(/=+$/, '');
  if (!s || !/^[A-Za-z0-9+/]+$/.test(s)) return null;
  if (s.length % 4 === 1) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < s.length; i += 1) {
    const value = B64_CHARS.indexOf(s[i]);
    if (value < 0) return null;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }
  if (bits > 0 && buffer !== 0) return null;
  try {
    return decodeURIComponent(
      bytes.map((byte) => `%${byte.toString(16).padStart(2, '0')}`).join(''),
    );
  } catch {
    return null;
  }
}

/** Parses the `data` parameter of /import?data=... or challengeapp://import?data=... */
export function parseSideQuestLink(data: string | undefined | null): SideQuestParseResult {
  const trimmed = (data ?? '').trim();
  if (!trimmed) return { ok: false, error: 'link-invalid' };
  const decoded = decodeBase64Utf8(trimmed);
  if (decoded === null) return { ok: false, error: 'link-invalid' };
  let raw: unknown;
  try {
    raw = JSON.parse(decoded.trim());
  } catch {
    return { ok: false, error: 'link-invalid' };
  }
  if (!isRecord(raw)) return { ok: false, error: 'link-invalid' };
  return parseSideQuestJson(raw);
}

// ---------------------------------------------------------------------------
// Preview helpers
// ---------------------------------------------------------------------------

/** Names of the preview fields that are still empty. */
export function missingSideQuestFields(t: SideQuestInput): SideQuestField[] {
  const missing: SideQuestField[] = [];
  if (!t.title || !t.title.trim()) missing.push('title');
  if (t.durationDays === undefined) missing.push('durationDays');
  if (!t.tracking) missing.push('tracking');
  const usesGoal = !t.tracking || t.tracking === 'counter' || t.tracking === 'best';
  if (usesGoal) {
    if (t.goal === undefined) missing.push('goal');
    if (!t.unit || !t.unit.trim()) missing.push('unit');
  }
  if (t.tasks.every((task) => !task.trim())) missing.push('tasks');
  if (!t.proof) missing.push('proof');
  return missing;
}

export interface SideQuestChallengeFields {
  type: ChallengeType;
  tracking: TrackingKind;
  unit: string;
  target?: number;
  higherWins: boolean;
  proof: ProofLevel;
}

/**
 * Maps the SideQuest tracker onto the Duell challenge fields.
 * counter -> custom + sum, points -> points duel, best -> custom + best,
 * checklist -> custom + checklist. Goal and unit only apply to counter/best.
 */
export function sideQuestChallengeFields(t: {
  tracking?: SideQuestTracking;
  goal?: number;
  unit?: string;
  proof?: ProofLevel;
}): SideQuestChallengeFields {
  const tracking = t.tracking ?? 'counter';
  const proof = t.proof ?? 'none';
  if (tracking === 'points') {
    return { type: 'points', tracking: 'sum', unit: '', higherWins: true, proof };
  }
  if (tracking === 'checklist') {
    return { type: 'custom', tracking: 'checklist', unit: '', higherWins: true, proof };
  }
  const fields: SideQuestChallengeFields = {
    type: 'custom',
    tracking: tracking === 'best' ? 'best' : 'sum',
    unit: (t.unit ?? '').trim(),
    higherWins: true,
    proof,
  };
  if (t.goal !== undefined && t.goal > 0) fields.target = t.goal;
  return fields;
}
