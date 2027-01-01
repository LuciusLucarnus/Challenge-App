export type Lang = 'de' | 'en';
export type ThemePref = 'system' | 'light' | 'dark';

/** Quality tiers of the year film. 720p is free, sharper tiers are one-time upgrades. */
export type FilmTier = '720p' | '1080p' | '1440p' | '4k';

/** Local one-time purchases for optional extras. No server, no real payment. */
export interface Purchases {
  /** Unlocked film tiers per challenge id, in the order bought. 720p is never stored. */
  filmTiers?: Record<string, FilmTier[]>;
  /** Challenge ids with the premium Wrapped unlocked. */
  wrapped?: string[];
  /** Test switch: simulates that every extra is bought. */
  testAll?: boolean;
}

/** Own look of the premium Wrapped: picked photos and a color set. */
export interface WrappedLook {
  /** Local photo references (file URI or data URL), at most 3. */
  photos?: string[];
  /** Palette id, see WRAPPED_PALETTES. */
  color?: string;
}

/** Either a plain string (user content) or a bilingual demo text. */
export type LocalText = string | { de: string; en: string };

export type ChallengeType = 'points' | 'money' | 'savings' | 'penalty' | 'custom';
/**
 * Participant id inside a challenge. `'me'` is always the local player.
 * Classic 1v1 duels use `'rival'` for the opponent; group challenges use one
 * id per opponent.
 */
export type Side = string;
export type ChallengeStatus = 'active' | 'finished';
/** How entries of a challenge are counted. */
export type TrackingKind = 'sum' | 'best' | 'checklist';
/** Which proof an entry needs: none, optional or required. */
export type ProofLevel = 'none' | 'optional' | 'required';

/** Life tracking: starting lives and forbidden actions that cost one life. */
export interface LivesConfig {
  start: number;
  triggers: LocalText[];
}

/** Where an imported challenge or draft came from. */
export interface ChallengeOrigin {
  source: 'sidequest';
  /** SideQuest quest id, e.g. "camino-francés". */
  questId?: string;
  /** Original SideQuest quest title, kept even if the challenge is renamed. */
  questName?: string;
}

/** Tracker kinds used in the SideQuest handover format. */
export type SideQuestTracking = 'counter' | 'points' | 'best' | 'checklist';

/** A starter template saved on this device. Not an active challenge yet. */
export interface DraftTemplate {
  id: string;
  createdAt: string;
  title: string;
  durationDays: number;
  tracking: SideQuestTracking;
  /** Target for counter and best. Absent for points and checklists. */
  goal?: number;
  /** Unit for counter and best. Empty for points and checklists. */
  unit: string;
  tasks: string[];
  proof: ProofLevel;
  origin?: ChallengeOrigin;
}

export type DraftTemplateInput = Omit<DraftTemplate, 'id' | 'createdAt'>;

/** Target languages with a built-in secret word list. */
export type SecretLanguage = 'en' | 'es';

/** One member of a secret language group. Only 'me' carries real progress. */
export interface LanguageMember {
  id: Side;
  name: string;
  /** 1-based course days marked as learned, sorted and unique. */
  learnedDays: number[];
}

/** A one-year secret language course. Day 1 is startDate. */
export interface LanguageCourse {
  id: string;
  /** Course name, e.g. "Geheimsprache 2027". */
  title: string;
  language: SecretLanguage;
  /** Six-character invite code for the group. */
  code: string;
  /** Local calendar day of day 1, YYYY-MM-DD. */
  startDate: string;
  createdAt: string;
  /** Local player is always first with id 'me'. */
  members: LanguageMember[];
  /** 1-based word days answered wrong in review; they come back first. */
  reviewBacklog?: number[];
}

/** One lost life: who lost it, when and which forbidden action caused it. */
export interface LifeLoss {
  id: string;
  side: Side;
  /** ISO timestamp of the loss. */
  at: string;
  /** Name of the forbidden action, kept as written when it was lost. */
  trigger: LocalText;
}
export type ReviewStatus = 'confirmed' | 'disputed';
export type ReactionKey = 'fire' | 'laugh' | 'strong';
export type Reactions = Partial<Record<ReactionKey, number>>;

export interface Rival {
  id: Side;
  name: string;
}

/** How the daily goal of an escalation challenge grows. */
export type EscalationKind = 'fixed' | 'step' | 'double';

/** Escalation challenge: a daily goal that grows, a missed day ends the run. */
export interface EscalationConfig {
  /** Goal on day 1. */
  start: number;
  /** fixed: same goal every day. step: + step each day. double: twice the day before. */
  kind: EscalationKind;
  /** Increase per day for kind 'step'. */
  step?: number;
  /** Optional daily cap: the goal never grows above this value. */
  cap?: number;
}

export interface LogReview {
  status: ReviewStatus;
  /** Participant that confirmed or disputed this entry. */
  by: Side;
  at: string;
}

export interface TaskDef {
  id: string;
  title: LocalText;
  emoji?: string;
  /** Optional target value for checklist tasks, e.g. pull-ups: 20. */
  target?: number;
}

/** Local proof attached to an entry: an image or a video. */
export interface LogMedia {
  photo?: string;
  video?: string;
}

export interface Log {
  id: string;
  side: Side;
  /** ISO timestamp, used for sorting and feed time. */
  at: string;
  /** Local calendar day, YYYY-MM-DD. */
  day: string;
  /** Amount for money, savings, custom and penalty challenges. */
  amount?: number;
  /** Points for a daily check-in in a points challenge. */
  points?: number;
  /** Completed task ids for a daily check-in. */
  taskIds?: string[];
  note?: LocalText;
  /** Local file URI (native) or data URL (web) of an attached proof image. */
  photo?: string;
  /** Local file URI (native) or local media reference (web) of a proof video. */
  video?: string;
  /** Set when another participant confirmed or disputed this entry. */
  review?: LogReview;
  /** Local tap reactions. Never present on disputed entries. */
  reactions?: Reactions;
  /** Set on a daily 10-second clip. One clip per player and calendar day. */
  clip?: boolean;
  /** Pixel size of the clip video, read when the clip is recorded or picked. */
  clipWidth?: number;
  clipHeight?: number;
}

export interface Challenge {
  id: string;
  type: ChallengeType;
  /** Sum, best entry or checklist. Older states default to 'sum'. */
  tracking: TrackingKind;
  /** Proof level for entries. Older states default to 'none'. */
  proof: ProofLevel;
  /** Daily 10-second clip: one clip per day on top of the normal tracking. */
  dailyClip?: boolean;
  /** Every clip counts as one day (daily clip template, sum tracker). Kept while the hook is off. */
  clipCounts?: boolean;
  /** Present when the challenge plays with lives. */
  lives?: LivesConfig;
  /** Escalation challenge: growing daily goal, a missed day puts you out. */
  escalation?: EscalationConfig;
  /** Solo challenge: only the local player takes part, no rival. */
  solo?: boolean;
  /** Lost lives in chronological order. Progress logs stay separate. */
  lifeLosses?: LifeLoss[];
  title: LocalText;
  /** First opponent's name. Kept in sync with rivals[0] for group challenges. */
  rivalName: string;
  /** Group challenges (3–6 players): all opponents, at least two. Absent for 1v1. */
  rivals?: Rival[];
  /** Six-character invite code. */
  code: string;
  /** What the loser gives. Empty string means no stake. */
  stake: LocalText;
  startDate: string;
  endDate: string;
  status: ChallengeStatus;
  createdAt: string;
  finishedAt?: string;
  /** Daily tasks (points), rules (penalty) or checklist items. */
  tasks: TaskDef[];
  /** Currency for money/savings/penalty, custom unit otherwise. Empty for points. */
  unit: string;
  dailyPoints: number;
  /** Savings goal or custom target. */
  target?: number;
  /** Custom challenges: true = higher value wins, false = lower value wins. */
  higherWins: boolean;
  penaltyPerMiss?: number;
  /** Daily reminder for this challenge on/off. Absent means off. */
  reminderEnabled?: boolean;
  /** Daily reminder time as HH:MM. Absent means the default 19:30. */
  reminderTime?: string;
  /** Set when a finished challenge sits in the archive. */
  archivedAt?: string;
  /** Set when the challenge was taken over from SideQuest. */
  origin?: ChallengeOrigin;
  /** Completed starter task ids (non-points challenges with starter tasks). */
  starterDone?: string[];
  logs: Log[];
}

export interface AppState {
  version: number;
  lang: Lang;
  /** Theme preference: follow the system or force light/dark. */
  theme: ThemePref;
  meName: string;
  selectedId: string | null;
  challenges: Challenge[];
  /** Saved drafts (templates), e.g. imported from SideQuest. */
  drafts: DraftTemplate[];
  /** Active secret language course. Absent when none was started. */
  language?: LanguageCourse;
  /** False until the first-start onboarding is finished or skipped. */
  onboardingDone: boolean;
  /** Sunday review reminder on/off. Absent means off. */
  weeklyReminderEnabled?: boolean;
  /** Sunday reminder time as HH:MM. Absent means the default 19:00. */
  weeklyReminderTime?: string;
  /** Local purchases of optional extras. Absent when nothing was bought or simulated. */
  purchases?: Purchases;
  /** Own photos and colors for the premium Wrapped, per challenge id. */
  wrappedLooks?: Record<string, WrappedLook>;
}
