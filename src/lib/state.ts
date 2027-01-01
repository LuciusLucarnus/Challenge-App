import { clipSize } from './clips';
import { normalizeEscalation } from './escalation';
import { generateInviteCode, normalizeCode } from './code';
import { MAX_PLAYERS } from './players';
import { normalizePurchases } from './purchases';
import { normalizeWrappedLooks } from './wrapped';
import type {
  AppState,
  Challenge,
  ChallengeOrigin,
  ChallengeType,
  DraftTemplate,
  Lang,
  LifeLoss,
  LivesConfig,
  LocalText,
  Log,
  ProofLevel,
  ReactionKey,
  Reactions,
  ReviewStatus,
  Rival,
  Side,
  TaskDef,
  ThemePref,
  TrackingKind,
} from './types';
import { normalizeLanguageCourse } from './language';
import { isValidReminderTime } from './reminderTime';

/** Version of the local state and of exported backups (backup schema version). */
export const STATE_VERSION = 12;

const MAX_LIVES = 10;

const TYPES: ChallengeType[] = ['points', 'money', 'savings', 'penalty', 'custom'];
const REACTION_KEYS: ReactionKey[] = ['fire', 'laugh', 'strong'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns null when invalid, {} when there are no reactions. */
function normalizeReactions(raw: unknown): Reactions | null {
  if (!isObj(raw)) return null;
  const out: Reactions = {};
  for (const key of REACTION_KEYS) {
    const value = raw[key];
    if (value === undefined) continue;
    if (!isNum(value) || !Number.isInteger(value) || value < 0 || value > 9999) return null;
    if (value > 0) out[key] = value;
  }
  return out;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isStr(v: unknown): v is string {
  return typeof v === 'string';
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function textOf(v: unknown): LocalText | null {
  if (typeof v === 'string') return v;
  if (isObj(v) && isStr(v.de) && isStr(v.en)) return { de: v.de, en: v.en };
  return null;
}

function normalizeLog(raw: unknown): Log | null {
  if (!isObj(raw)) return null;
  if (!isStr(raw.id) || !raw.id || !isStr(raw.side) || !raw.side) return null;
  if (!isStr(raw.day) || !DAY_RE.test(raw.day)) return null;
  if (!isStr(raw.at) || Number.isNaN(Date.parse(raw.at))) return null;
  const log: Log = { id: raw.id, side: raw.side, day: raw.day, at: raw.at };
  if (raw.amount !== undefined) {
    if (!isNum(raw.amount)) return null;
    log.amount = raw.amount;
  }
  if (raw.points !== undefined) {
    if (!isNum(raw.points)) return null;
    log.points = raw.points;
  }
  if (raw.taskIds !== undefined) {
    if (!Array.isArray(raw.taskIds) || !raw.taskIds.every(isStr)) return null;
    log.taskIds = raw.taskIds;
  }
  if (raw.note !== undefined) {
    const note = textOf(raw.note);
    if (note == null) return null;
    log.note = note;
  }
  if (raw.photo !== undefined) {
    if (!isStr(raw.photo)) return null;
    log.photo = raw.photo;
  }
  if (raw.video !== undefined) {
    if (!isStr(raw.video)) return null;
    log.video = raw.video;
  }
  if (raw.clip === true) {
    log.clip = true;
    // Clip resolution is optional: invalid values are dropped, the clip stays.
    const size = clipSize(raw.clipWidth, raw.clipHeight);
    if (size) {
      log.clipWidth = size.width;
      log.clipHeight = size.height;
    }
  }
  if (raw.review !== undefined) {
    if (!isObj(raw.review)) return null;
    const status = raw.review.status;
    if (status !== 'confirmed' && status !== 'disputed') return null;
    if (!isStr(raw.review.by) || !raw.review.by) return null;
    if (!isStr(raw.review.at) || Number.isNaN(Date.parse(raw.review.at))) return null;
    log.review = {
      status: status as ReviewStatus,
      by: raw.review.by,
      at: raw.review.at,
    };
  }
  if (raw.reactions !== undefined) {
    const reactions = normalizeReactions(raw.reactions);
    if (!reactions) return null;
    if (Object.keys(reactions).length > 0) log.reactions = reactions;
  }
  // Disputed entries never carry reactions.
  if (log.review?.status === 'disputed') delete log.reactions;
  return log;
}

function normalizeTask(raw: unknown): TaskDef | null {
  if (!isObj(raw) || !isStr(raw.id) || !raw.id) return null;
  const title = textOf(raw.title);
  if (title == null) return null;
  // Targets are optional. Invalid values from foreign data are dropped so
  // that older or hand-edited states still load.
  const target = isNum(raw.target) && raw.target > 0 ? raw.target : undefined;
  return {
    id: raw.id,
    title,
    emoji: isStr(raw.emoji) ? raw.emoji : undefined,
    target,
  };
}

/** Invalid life settings from foreign data are dropped; the challenge stays. */
function normalizeLives(raw: unknown): LivesConfig | undefined {
  if (!isObj(raw)) return undefined;
  const start = raw.start;
  if (!isNum(start) || !Number.isInteger(start) || start < 1 || start > MAX_LIVES) return undefined;
  if (!Array.isArray(raw.triggers)) return undefined;
  const triggers: LocalText[] = [];
  for (const item of raw.triggers) {
    const text = textOf(item);
    if (text == null) continue;
    if (typeof text === 'string') {
      if (text.trim()) triggers.push(text.trim());
    } else if (text.de.trim() && text.en.trim()) {
      triggers.push({ de: text.de.trim(), en: text.en.trim() });
    }
  }
  if (triggers.length === 0) return undefined;
  return { start, triggers };
}

function normalizeLifeLosses(raw: unknown): LifeLoss[] {
  if (!Array.isArray(raw)) return [];
  const out: LifeLoss[] = [];
  for (const item of raw) {
    if (!isObj(item) || !isStr(item.id) || !item.id || !isStr(item.side) || !item.side) continue;
    if (!isStr(item.at) || Number.isNaN(Date.parse(item.at))) continue;
    const trigger = textOf(item.trigger);
    if (trigger == null) continue;
    out.push({ id: item.id, side: item.side, at: item.at, trigger });
  }
  return out;
}

function normalizeRivals(raw: unknown): Rival[] | null {
  if (!Array.isArray(raw)) return null;
  const rivals: Rival[] = [];
  const ids = new Set<Side>();
  for (const item of raw) {
    if (!isObj(item) || !isStr(item.id) || !isStr(item.name)) return null;
    const name = item.name.trim();
    if (!name || item.id === 'me' || ids.has(item.id)) return null;
    ids.add(item.id);
    rivals.push({ id: item.id, name });
  }
  if (rivals.length < 2 || rivals.length > MAX_PLAYERS - 1) return null;
  return rivals;
}

/** Origin of a challenge or draft taken over from SideQuest. Invalid data is dropped. */
function normalizeOrigin(raw: unknown): ChallengeOrigin | undefined {
  if (!isObj(raw) || raw.source !== 'sidequest') return undefined;
  const origin: ChallengeOrigin = { source: 'sidequest' };
  if (isStr(raw.questId) && raw.questId.trim()) origin.questId = raw.questId.trim();
  if (isStr(raw.questName) && raw.questName.trim()) origin.questName = raw.questName.trim();
  return origin;
}

/** Saved drafts from SideQuest or the import preview. Invalid ones are skipped. */
function normalizeDraft(raw: unknown): DraftTemplate | null {
  if (!isObj(raw)) return null;
  if (!isStr(raw.id) || !raw.id.trim()) return null;
  if (!isStr(raw.createdAt) || Number.isNaN(Date.parse(raw.createdAt))) return null;
  if (!isStr(raw.title) || !raw.title.trim()) return null;
  if (!isNum(raw.durationDays) || !Number.isInteger(raw.durationDays) || raw.durationDays < 1) {
    return null;
  }
  if (
    raw.tracking !== 'counter' &&
    raw.tracking !== 'points' &&
    raw.tracking !== 'best' &&
    raw.tracking !== 'checklist'
  ) {
    return null;
  }
  const proof: ProofLevel =
    raw.proof === 'optional' || raw.proof === 'required' ? raw.proof : 'none';
  const draft: DraftTemplate = {
    id: raw.id.trim(),
    createdAt: raw.createdAt,
    title: raw.title.trim(),
    durationDays: raw.durationDays,
    tracking: raw.tracking,
    unit: isStr(raw.unit) ? raw.unit.trim() : '',
    tasks: Array.isArray(raw.tasks)
      ? raw.tasks.filter(isStr).map((task) => task.trim()).filter((task) => task.length > 0)
      : [],
    proof,
  };
  if (isNum(raw.goal) && raw.goal > 0) draft.goal = raw.goal;
  const origin = normalizeOrigin(raw.origin);
  if (origin) draft.origin = origin;
  return draft;
}

function normalizeDrafts(raw: unknown): DraftTemplate[] {
  if (!Array.isArray(raw)) return [];
  const out: DraftTemplate[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    const draft = normalizeDraft(item);
    if (!draft || ids.has(draft.id)) continue;
    ids.add(draft.id);
    out.push(draft);
  }
  return out;
}

function normalizeChallenge(raw: unknown, takenCodes: string[]): Challenge | null {
  if (!isObj(raw)) return null;
  if (!isStr(raw.id) || !raw.id.trim()) return null;
  if (!isStr(raw.type) || !TYPES.includes(raw.type as ChallengeType)) return null;
  const title = textOf(raw.title);
  if (title == null) return null;
  if (typeof title === 'string' && !title.trim()) return null;
  const stake = textOf(raw.stake);
  if (stake == null) return null;
  if (!isStr(raw.startDate) || !DAY_RE.test(raw.startDate)) return null;
  if (!isStr(raw.endDate) || !DAY_RE.test(raw.endDate)) return null;
  if (!isStr(raw.createdAt) || Number.isNaN(Date.parse(raw.createdAt))) return null;
  if (raw.status !== 'active' && raw.status !== 'finished') return null;
  if (!Array.isArray(raw.tasks) || !Array.isArray(raw.logs)) return null;

  // States from before round 7 have neither field: their entries always
  // showed sums and needed no proof.
  const tracking: TrackingKind =
    raw.tracking === 'best' || raw.tracking === 'checklist' ? raw.tracking : 'sum';
  const proof: ProofLevel =
    raw.proof === 'optional' || raw.proof === 'required' ? raw.proof : 'none';
  // States from before round 13 have neither field and behave as before.
  const dailyClip = raw.dailyClip === true ? true : undefined;
  // clipCounts marks the daily clip template. It stays saved while the hook is
  // off so switching it on again restores "every clip counts as one day"; a
  // tracker that does not add up never counts clip days.
  const clipCounts = raw.clipCounts === true && tracking === 'sum' ? true : undefined;

  const tasks: TaskDef[] = [];
  for (const t of raw.tasks) {
    const task = normalizeTask(t);
    if (!task) return null;
    tasks.push(task);
  }
  const logs: Log[] = [];
  for (const l of raw.logs) {
    const log = normalizeLog(l);
    if (!log) return null;
    logs.push(log);
  }

  // Group rosters are optional. When present they must describe 2–5 opponents.
  // An escalation challenge may run solo: no rival, only the local player.
  const escalation = normalizeEscalation(raw.escalation);
  const solo = escalation !== undefined && raw.solo === true ? true : undefined;
  let rivals: Rival[] | undefined;
  if (raw.rivals !== undefined && !solo) {
    const normalized = normalizeRivals(raw.rivals);
    if (!normalized) return null;
    rivals = normalized;
  }

  let rivalName = solo
    ? ''
    : rivals
      ? rivals[0].name
      : isStr(raw.rivalName)
        ? raw.rivalName.trim()
        : '';
  if (!solo && !rivalName) return null;

  const validIds = new Set<Side>(
    solo ? ['me'] : ['me', ...(rivals ? rivals.map((r) => r.id) : ['rival'])],
  );
  for (const log of logs) {
    if (!validIds.has(log.side)) return null;
    if (log.review && !validIds.has(log.review.by)) return null;
  }

  // States from before round 8 have neither field and behave as before.
  const lives = normalizeLives(raw.lives);
  const lifeLosses = lives
    ? normalizeLifeLosses(raw.lifeLosses).filter((loss) => validIds.has(loss.side))
    : [];

  let code = isStr(raw.code) ? normalizeCode(raw.code) : '';
  if (code.length !== 6 || takenCodes.includes(code)) {
    code = generateInviteCode(typeof title === 'string' ? title : title.de, takenCodes);
  }
  takenCodes.push(code);

  if (raw.finishedAt !== undefined && (!isStr(raw.finishedAt) || Number.isNaN(Date.parse(raw.finishedAt)))) {
    return null;
  }
  if (raw.target !== undefined && (!isNum(raw.target) || raw.target <= 0)) return null;
  if (raw.penaltyPerMiss !== undefined && (!isNum(raw.penaltyPerMiss) || raw.penaltyPerMiss < 0)) {
    return null;
  }
  if (raw.reminderTime !== undefined && (!isStr(raw.reminderTime) || !isValidReminderTime(raw.reminderTime))) {
    return null;
  }
  if (raw.archivedAt !== undefined && (!isStr(raw.archivedAt) || Number.isNaN(Date.parse(raw.archivedAt)))) {
    return null;
  }
  // States from before round 9 have no reminder switch and no archive.
  const reminderEnabled = raw.reminderEnabled === true ? true : undefined;
  const archivedAt = raw.status === 'finished' && isStr(raw.archivedAt) ? raw.archivedAt : undefined;
  const origin = normalizeOrigin(raw.origin);
  let starterDone: string[] | undefined;
  if (raw.starterDone !== undefined) {
    if (!Array.isArray(raw.starterDone) || !raw.starterDone.every(isStr)) return null;
    const taskIds = new Set(tasks.map((t) => t.id));
    const kept = Array.from(new Set(raw.starterDone.filter((taskId) => taskIds.has(taskId))));
    if (kept.length > 0) starterDone = kept;
  }

  return {
    id: raw.id,
    type: raw.type as ChallengeType,
    tracking,
    proof,
    dailyClip,
    clipCounts,
    lives,
    escalation,
    solo,
    lifeLosses: lifeLosses.length > 0 ? lifeLosses : undefined,
    title,
    rivalName,
    rivals,
    code,
    stake,
    startDate: raw.startDate,
    endDate: raw.endDate,
    status: raw.status,
    createdAt: raw.createdAt,
    finishedAt: isStr(raw.finishedAt) ? raw.finishedAt : undefined,
    tasks,
    unit: isStr(raw.unit) ? raw.unit : '',
    dailyPoints: isNum(raw.dailyPoints) && raw.dailyPoints > 0 ? raw.dailyPoints : 100,
    target: isNum(raw.target) ? raw.target : undefined,
    higherWins: typeof raw.higherWins === 'boolean' ? raw.higherWins : true,
    penaltyPerMiss: isNum(raw.penaltyPerMiss) ? raw.penaltyPerMiss : undefined,
    reminderEnabled,
    reminderTime: isStr(raw.reminderTime) ? raw.reminderTime : undefined,
    archivedAt,
    origin,
    starterDone,
    logs,
  };
}

/**
 * Validates a state-shaped object (local storage or backup) and fills in
 * defaults for older versions. Returns null when something is broken.
 */
export function normalizeAppState(raw: unknown): AppState | null {
  if (!isObj(raw)) return null;
  const lang = raw.lang;
  if (lang !== 'de' && lang !== 'en') return null;
  if (!isStr(raw.meName) || !raw.meName.trim()) return null;
  if (!Array.isArray(raw.challenges)) return null;

  const takenCodes: string[] = [];
  const ids = new Set<string>();
  const challenges: Challenge[] = [];
  for (const item of raw.challenges) {
    const challenge = normalizeChallenge(item, takenCodes);
    if (!challenge || ids.has(challenge.id)) return null;
    ids.add(challenge.id);
    challenges.push(challenge);
  }

  // States from before round 11 have no drafts.
  const drafts = normalizeDrafts(raw.drafts);

  // States from before round 12 have no secret language. Invalid course data
  // is dropped; the rest of the state stays usable.
  const language = normalizeLanguageCourse(raw.language);

  const selectedId =
    isStr(raw.selectedId) && ids.has(raw.selectedId)
      ? raw.selectedId
      : challenges[0]?.id ?? null;

  // States from before round 4 have no onboarding flag: they already know
  // the app, so onboarding is marked as done instead of showing it again.
  const onboardingDone =
    typeof raw.onboardingDone === 'boolean' ? raw.onboardingDone : true;

  const theme: ThemePref =
    raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system'
      ? raw.theme
      : 'system';

  // Weekly review reminder: states from before round 10 have neither field.
  if (raw.weeklyReminderEnabled !== undefined && typeof raw.weeklyReminderEnabled !== 'boolean') {
    return null;
  }
  if (
    raw.weeklyReminderTime !== undefined &&
    (!isStr(raw.weeklyReminderTime) || !isValidReminderTime(raw.weeklyReminderTime))
  ) {
    return null;
  }
  const weeklyReminderEnabled = raw.weeklyReminderEnabled === true ? true : undefined;
  const weeklyReminderTime = isStr(raw.weeklyReminderTime) ? raw.weeklyReminderTime : undefined;

  // Round 14: purchases of optional extras and the own look of the premium
  // Wrapped. States from before have neither field and stay valid.
  const purchases = normalizePurchases(raw.purchases);
  const wrappedLooks = normalizeWrappedLooks(raw.wrappedLooks);

  const state: AppState = {
    version: STATE_VERSION,
    lang: lang as Lang,
    theme,
    meName: raw.meName.trim(),
    selectedId,
    challenges,
    drafts,
    language,
    onboardingDone,
    weeklyReminderEnabled,
    weeklyReminderTime,
  };
  if (purchases) state.purchases = purchases;
  if (wrappedLooks) state.wrappedLooks = wrappedLooks;
  return state;
}
