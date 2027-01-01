import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { addDays, todayKey } from './date';
import { ClipSize, withClipStartToday, withDailyClip, withDailyClipSwitch } from './clips';
import { generateInviteCode } from './code';
import {
  escalationDayNumber,
  escalationDays,
  escalationEnabled,
  escalationOutcome,
  normalizeEscalation,
} from './escalation';
import { withFilmTier, withTestAll, withWrappedPremium } from './purchases';
import { loc, Translate, translate } from './i18n';
import {
  COURSE_DAYS,
  courseDay,
  normalizeLearnedDays,
  wordCount,
  wordForDay,
} from './language';
import { livesDecided, livesEnabled, remainingLives } from './lives';
import { clearStoredMedia, removeMedia } from './media';
import { MAX_EXTRA_RIVALS, MAX_PLAYERS, ME, participantIds, rivalsOf } from './players';
import { isValidReminderTime } from './reminderTime';
import { buildSeed } from './seed';
import { sumPoints } from './scoring';
import { normalizeAppState, STATE_VERSION } from './state';
import {
  checklistLogOf,
  hasMedia,
  mediaOf,
  usesPenaltySheet,
  usesValueSheet,
  validTaskIds,
  withTrackingKind,
} from './tracking';
import { normalizeWrappedLooks } from './wrapped';
import {
  AppState,
  Challenge,
  ChallengeOrigin,
  ChallengeType,
  DraftTemplate,
  DraftTemplateInput,
  EscalationConfig,
  FilmTier,
  Lang,
  LanguageCourse,
  LanguageMember,
  LifeLoss,
  LocalText,
  Log,
  LogMedia,
  ProofLevel,
  Purchases,
  ReactionKey,
  Reactions,
  ReviewStatus,
  Rival,
  SecretLanguage,
  Side,
  ThemePref,
  TrackingKind,
  WrappedLook,
} from './types';

const STORAGE_KEY = 'duell.state.v1';
const DEFAULT_NAME = 'Lukas';

let counter = 0;
function uid(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function freshState(lang: Lang = 'de', meName = DEFAULT_NAME): AppState {
  const seed = buildSeed();
  return {
    version: STATE_VERSION,
    lang,
    theme: 'system',
    meName,
    selectedId: seed.selectedId,
    challenges: seed.challenges,
    drafts: [],
    onboardingDone: false,
  };
}

export interface NewChallengeInput {
  type: ChallengeType;
  title: string;
  rivalName: string;
  /** Additional players. One or more turns the duel into a group (3–6 players). */
  extraRivals?: string[];
  stake: string;
  durationDays: number;
  /** First day of the challenge. Defaults to today. */
  startDate?: string;
  /** Daily 10-second clip as extra proof. */
  dailyClip?: boolean;
  /** Clip days are the tracker entries (daily clip template only). */
  clipCounts?: boolean;
  tasks: { title: string; emoji?: string; target?: number }[];
  /** How entries count: sum, best entry or checklist. */
  tracking: TrackingKind;
  /** Which proof an entry needs. */
  proof: ProofLevel;
  /** Life tracking: start lives and forbidden actions. Absent = no lives. */
  lives?: { start: number; triggers: LocalText[] };
  /** Escalation challenge: growing daily goal, a missed day puts you out. */
  escalation?: EscalationConfig;
  /** Solo challenge without an opponent. Only used together with escalation. */
  solo?: boolean;
  unit: string;
  target?: number;
  higherWins: boolean;
  penaltyPerMiss?: number;
  /** Set when the challenge comes from SideQuest. */
  origin?: ChallengeOrigin;
}

export interface NewLanguageInput {
  language: SecretLanguage;
  /** Course name, e.g. "Geheimsprache 2027". */
  title: string;
  /** Optional friends for the group. Empty starts a solo course. */
  friends: string[];
}

interface Store {
  ready: boolean;
  lang: Lang;
  theme: ThemePref;
  meName: string;
  selectedId: string | null;
  challenges: Challenge[];
  /** Saved drafts (templates), e.g. imported from SideQuest. */
  drafts: DraftTemplate[];
  /** Active secret language course, if one was started. */
  language?: LanguageCourse;
  onboardingDone: boolean;
  /** Sunday review reminder. Off by default. */
  weeklyReminderEnabled: boolean;
  /** Weekly reminder time as HH:MM, or undefined for the default 19:00. */
  weeklyReminderTime: string | undefined;
  /** Local purchases of optional extras. Empty when nothing was bought. */
  purchases: Purchases;
  /** Own photos and colors of the premium Wrapped, per challenge id. */
  wrappedLooks: Record<string, WrappedLook>;
  setLang: (lang: Lang) => void;
  setTheme: (theme: ThemePref) => void;
  setMeName: (name: string) => void;
  setSelected: (id: string) => void;
  createChallenge: (input: NewChallengeInput) => Challenge;
  /** Saves a starter template. It does not start a challenge. */
  saveDraft: (input: DraftTemplateInput) => DraftTemplate;
  deleteDraft: (id: string) => void;
  /** Starts a one-year secret language course. Day 1 is today. */
  createLanguage: (input: NewLanguageInput) => LanguageCourse;
  /** Marks today's word as learned. Missed days cannot be made up. */
  learnLanguageToday: () => void;
  /** Adds friends to the language group, up to six players in total. */
  addLanguageFriends: (names: string[]) => void;
  /** Records a review answer. Wrong words return first in the next round. */
  markLanguageReview: (day: number, correct: boolean) => void;
  /** Deletes the secret language course and all learned days. */
  resetLanguage: () => void;
  /** Starts over in another language, keeping course name and friends. */
  switchLanguage: (language: SecretLanguage) => void;
  toggleTask: (challengeId: string, side: Side, taskId: string) => void;
  addValueLog: (
    challengeId: string,
    side: Side,
    amount: number,
    note?: string,
    media?: LogMedia,
  ) => void;
  addPenaltyLog: (
    challengeId: string,
    side: Side,
    note?: LocalText,
    media?: LogMedia,
  ) => void;
  deleteLog: (challengeId: string, logId: string) => void;
  reviewLog: (challengeId: string, logId: string, status: ReviewStatus | null) => void;
  /** Toggles a tap reaction. Disputed entries ignore reactions. */
  reactToLog: (challengeId: string, logId: string, key: ReactionKey) => void;
  setLogMedia: (challengeId: string, logId: string, media: LogMedia | undefined) => void;
  /** Saves a clip for one calendar day (default today) and one player. Same day replaces the clip. */
  saveDailyClip: (challengeId: string, side: Side, video: string, size?: ClipSize, day?: string) => void;
  /** Moves the start of a film that has not begun yet to today. */
  startDailyClipToday: (challengeId: string) => void;
  /** Stores measured clip resolutions on the clip logs of one film. */
  saveClipSizes: (challengeId: string, sizes: Record<string, ClipSize>) => void;
  /** Turns the daily 10-second clip on or off. Existing clips stay saved. */
  setDailyClip: (challengeId: string, on: boolean) => void;
  /** Changes how entries count. Existing entries stay saved. */
  setTracking: (challengeId: string, tracking: TrackingKind) => void;
  /** Changes the proof level for new entries. */
  setProof: (challengeId: string, proof: ProofLevel) => void;
  /** Takes one life from a participant for the chosen forbidden action. */
  loseLife: (challengeId: string, side: Side, triggerIndex: number) => void;
  /** Ticks a checklist task for one player. Blocks when required proof is missing. */
  toggleChecklistTask: (challengeId: string, side: Side, taskId: string) => void;
  /** Attaches or removes the proof of a player's checklist entry. */
  setChecklistMedia: (challengeId: string, side: Side, media: LogMedia | undefined) => void;
  setReminderTime: (challengeId: string, time: string) => void;
  /** Turns the daily reminder of one active challenge on or off. */
  setReminderEnabled: (challengeId: string, on: boolean) => void;
  /** Turns the Sunday weekly review reminder on or off. */
  setWeeklyReminderEnabled: (on: boolean) => void;
  /** Sets the Sunday reminder time as HH:MM. */
  setWeeklyReminderTime: (time: string) => void;
  /** Unlocks one film tier for one film for good (simulated purchase, no real payment). */
  buyFilmTier: (challengeId: string, tier: FilmTier) => void;
  /** Unlocks the premium Wrapped for one challenge for good (simulated purchase). */
  buyWrapped: (challengeId: string) => void;
  /** Test switch: simulates that every extra is bought. */
  setTestAllPurchases: (on: boolean) => void;
  /** Clears every local purchase and ends the test switch. */
  resetPurchases: () => void;
  /** Saves or clears own photos and color of the Wrapped of one challenge. */
  setWrappedLook: (challengeId: string, look: WrappedLook | undefined) => void;
  completeOnboarding: () => void;
  toggleStarterTask: (challengeId: string, taskId: string) => void;
  /** Take over an existing seat: swaps the local player with that participant. */
  joinChallenge: (challengeId: string, seatId: Side) => void;
  finishChallenge: (challengeId: string) => void;
  /** Moves a finished challenge into the archive. */
  archiveChallenge: (challengeId: string) => void;
  /** Brings an archived challenge back to the finished list. */
  restoreChallenge: (challengeId: string) => void;
  resetDemo: () => void;
  /** Full local state for a backup export. */
  getBackupState: () => AppState;
  /** Replaces all local data with a validated backup state. */
  importState: (next: AppState) => void;
}

const StoreContext = createContext<Store | null>(null);

function updateChallenge(
  state: AppState,
  id: string,
  fn: (c: Challenge) => Challenge,
): AppState {
  return {
    ...state,
    challenges: state.challenges.map((c) => (c.id === id ? fn(c) : c)),
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loaded: AppState | null = null;
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) loaded = normalizeAppState(JSON.parse(raw));
      } catch {
        loaded = null;
      }
      if (!cancelled) setState(loaded ?? freshState());
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!state) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const setLang = useCallback((lang: Lang) => {
    setState((prev) => (prev ? { ...prev, lang } : prev));
  }, []);

  const setTheme = useCallback((theme: ThemePref) => {
    setState((prev) => (prev ? { ...prev, theme } : prev));
  }, []);

  const setMeName = useCallback((name: string) => {
    setState((prev) => (prev ? { ...prev, meName: name } : prev));
  }, []);

  const setSelected = useCallback((id: string) => {
    setState((prev) => (prev ? { ...prev, selectedId: id } : prev));
  }, []);

  const createChallenge = useCallback(
    (input: NewChallengeInput): Challenge => {
      const now = new Date();
      const today = todayKey();
      const title = input.title.trim();
      const escalation = normalizeEscalation(input.escalation);
      const solo = escalation !== undefined && input.solo === true ? true : undefined;
      const firstRival = solo ? '' : input.rivalName.trim();
      const seen = new Set([firstRival.toLowerCase()]);
      const extras: string[] = [];
      for (const rawName of solo ? [] : input.extraRivals ?? []) {
        const name = rawName.trim();
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        extras.push(name);
        if (extras.length >= MAX_EXTRA_RIVALS) break;
      }
      const rivals: Rival[] | undefined =
        extras.length > 0
          ? [
              { id: 'rival', name: firstRival },
              ...extras.map((name, i) => ({ id: `p-${uid('r')}-${i}`, name })),
            ]
          : undefined;
      let lives: Challenge['lives'];
      if (input.lives) {
        const triggers = input.lives.triggers
          .map((text) => (typeof text === 'string' ? text.trim() : text))
          .filter((text) =>
            typeof text === 'string'
              ? text.length > 0
              : text.de.trim().length > 0 && text.en.trim().length > 0,
          );
        const start = Math.max(1, Math.min(10, Math.round(input.lives.start)));
        if (triggers.length > 0) lives = { start, triggers };
      }
      const takenCodes = (state?.challenges ?? []).map((c) => c.code).filter(Boolean);
      const startDate =
        input.startDate && /^\d{4}-\d{2}-\d{2}$/.test(input.startDate)
          ? input.startDate
          : today;
      const dailyClip = input.dailyClip === true ? true : undefined;
      const challenge: Challenge = {
        id: uid('c'),
        type: input.type,
        tracking: input.tracking,
        proof: input.proof,
        dailyClip,
        clipCounts: dailyClip && input.clipCounts === true ? true : undefined,
        lives,
        escalation,
        solo,
        title,
        rivalName: firstRival,
        rivals,
        code: generateInviteCode(title, takenCodes),
        stake: input.stake.trim(),
        startDate,
        endDate: addDays(startDate, input.durationDays),
        status: 'active',
        createdAt: now.toISOString(),
        tasks: input.tasks
          .map((t) => ({
            title: t.title.trim(),
            emoji: t.emoji,
            target: t.target && t.target > 0 ? t.target : undefined,
          }))
          .filter((t) => t.title.length > 0)
          .map((t, i) => ({
            id: `t-${i + 1}-${uid('x')}`,
            title: t.title,
            emoji: t.emoji,
            target: t.target,
          })),
        unit: input.unit,
        dailyPoints: 100,
        target: input.target,
        higherWins: input.higherWins,
        penaltyPerMiss: input.penaltyPerMiss,
        origin: input.origin,
        logs: [],
      };
      setState((prev) =>
        prev
          ? {
              ...prev,
              challenges: [challenge, ...prev.challenges],
              selectedId: challenge.id,
            }
          : prev,
      );
      return challenge;
    },
    [state],
  );

  const saveDraft = useCallback((input: DraftTemplateInput): DraftTemplate => {
    const draft: DraftTemplate = {
      ...input,
      id: uid('draft'),
      createdAt: new Date().toISOString(),
      title: input.title.trim(),
      unit: input.unit.trim(),
      tasks: input.tasks.map((task) => task.trim()).filter((task) => task.length > 0),
    };
    setState((prev) =>
      prev ? { ...prev, drafts: [draft, ...(prev.drafts ?? [])] } : prev,
    );
    return draft;
  }, []);

  const deleteDraft = useCallback((id: string) => {
    setState((prev) =>
      prev ? { ...prev, drafts: (prev.drafts ?? []).filter((draft) => draft.id !== id) } : prev,
    );
  }, []);

  const createLanguage = useCallback(
    (input: NewLanguageInput): LanguageCourse => {
      const today = todayKey();
      const title = input.title.trim() || 'Geheimsprache 2027';
      const seen = new Set<string>();
      const friends: LanguageMember[] = [];
      for (const rawName of input.friends ?? []) {
        const name = rawName.trim();
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        friends.push({ id: `p-${uid('l')}-${friends.length}`, name, learnedDays: [] });
        if (friends.length >= MAX_PLAYERS - 1) break;
      }
      const takenCodes = [
        ...(state?.challenges ?? []).map((c) => c.code),
        ...(state?.language ? [state.language.code] : []),
      ].filter(Boolean);
      const course: LanguageCourse = {
        id: uid('lang'),
        title,
        language: input.language,
        code: generateInviteCode(title, takenCodes),
        startDate: today,
        createdAt: new Date().toISOString(),
        members: [
          { id: ME, name: state?.meName ?? DEFAULT_NAME, learnedDays: [] },
          ...friends,
        ],
      };
      setState((prev) => (prev ? { ...prev, language: course } : prev));
      return course;
    },
    [state],
  );

  const learnLanguageToday = useCallback(() => {
    const today = todayKey();
    setState((prev) => {
      const course = prev?.language;
      if (!prev || !course) return prev;
      const day = courseDay(course.startDate, today);
      if (day < 1 || day > COURSE_DAYS) return prev;
      // Days without a word yet and missed days cannot be marked as learned.
      if (!wordForDay(course.language, day)) return prev;
      const me = course.members.find((member) => member.id === ME);
      if (!me || me.learnedDays.includes(day)) return prev;
      const learnedDays = normalizeLearnedDays([...me.learnedDays, day]);
      return {
        ...prev,
        language: {
          ...course,
          members: course.members.map((member) =>
            member.id === ME ? { ...member, learnedDays } : member,
          ),
        },
      };
    });
  }, []);

  const addLanguageFriends = useCallback((names: string[]) => {
    setState((prev) => {
      const course = prev?.language;
      if (!prev || !course) return prev;
      const members = [...course.members];
      const seen = new Set(members.map((member) => member.name.trim().toLowerCase()));
      for (const rawName of names) {
        const name = rawName.trim();
        if (!name || seen.has(name.toLowerCase()) || members.length >= MAX_PLAYERS) continue;
        seen.add(name.toLowerCase());
        members.push({ id: `p-${uid('l')}-${members.length}`, name, learnedDays: [] });
      }
      if (members.length === course.members.length) return prev;
      return { ...prev, language: { ...course, members } };
    });
  }, []);

  const markLanguageReview = useCallback((day: number, correct: boolean) => {
    setState((prev) => {
      const course = prev?.language;
      if (!prev || !course) return prev;
      if (!Number.isInteger(day) || day < 1 || day > wordCount(course.language)) return prev;
      const backlog = new Set(course.reviewBacklog ?? []);
      if (correct) {
        if (!backlog.has(day)) return prev;
        backlog.delete(day);
      } else {
        if (backlog.has(day)) return prev;
        backlog.add(day);
      }
      const next = normalizeLearnedDays([...backlog]);
      const language: LanguageCourse = { ...course };
      if (next.length > 0) language.reviewBacklog = next;
      else delete language.reviewBacklog;
      return { ...prev, language };
    });
  }, []);

  const resetLanguage = useCallback(() => {
    setState((prev) => {
      if (!prev?.language) return prev;
      const next = { ...prev };
      delete next.language;
      return next;
    });
  }, []);

  const switchLanguage = useCallback((language: SecretLanguage) => {
    setState((prev) => {
      const course = prev?.language;
      if (!prev || !course) return prev;
      const takenCodes = prev.challenges.map((c) => c.code).filter(Boolean);
      const friends: LanguageMember[] = course.members
        .filter((member) => member.id !== ME)
        .slice(0, MAX_PLAYERS - 1)
        .map((member) => ({ id: member.id, name: member.name, learnedDays: [] }));
      const next: LanguageCourse = {
        id: uid('lang'),
        title: course.title,
        language,
        code: generateInviteCode(course.title, takenCodes),
        startDate: todayKey(),
        createdAt: new Date().toISOString(),
        members: [{ id: ME, name: prev.meName, learnedDays: [] }, ...friends],
      };
      return { ...prev, language: next };
    });
  }, []);

  const toggleTask = useCallback(
    (challengeId: string, side: Side, taskId: string) => {
      const today = todayKey();
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => {
          if (c.status !== 'active' || c.type !== 'points') return c;
          const existing = c.logs.find((l) => l.side === side && l.day === today);
          if (!existing) {
            const taskIds = [taskId];
            const log: Log = {
              id: uid('log'),
              side,
              at: new Date().toISOString(),
              day: today,
              taskIds,
              points: sumPoints(c, taskIds),
            };
            return { ...c, logs: [...c.logs, log] };
          }
          const had = existing.taskIds?.includes(taskId) ?? false;
          const taskIds = had
            ? (existing.taskIds ?? []).filter((id) => id !== taskId)
            : [...(existing.taskIds ?? []), taskId];
          if (taskIds.length === 0) {
            return { ...c, logs: c.logs.filter((l) => l.id !== existing.id) };
          }
          return {
            ...c,
            logs: c.logs.map((l) =>
              l.id === existing.id
                ? {
                    ...l,
                    taskIds,
                    points: sumPoints(c, taskIds),
                    at: new Date().toISOString(),
                  }
                : l,
            ),
          };
        });
      });
    },
    [],
  );

  const addValueLog = useCallback(
    (challengeId: string, side: Side, amount: number, note?: string, media?: LogMedia) => {
      const trimmed = note?.trim();
      const log: Log = {
        id: uid('log'),
        side,
        at: new Date().toISOString(),
        day: todayKey(),
        amount,
        note: trimmed ? trimmed : undefined,
        photo: media?.photo || undefined,
        video: media?.video || undefined,
      };
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => {
          if (c.status !== 'active' || !usesValueSheet(c)) return c;
          if (escalationEnabled(c)) {
            // Only players still in the race log, and only on days of the plan.
            if (!participantIds(c).includes(side)) return c;
            const dayNumber = escalationDayNumber(c, log.day);
            if (dayNumber < 1 || dayNumber > escalationDays(c)) return c;
            if (escalationOutcome(c, log.day).out.includes(side)) return c;
          }
          return { ...c, logs: [...c.logs, log] };
        });
      });
    },
    [],
  );

  const addPenaltyLog = useCallback(
    (challengeId: string, side: Side, note?: LocalText, media?: LogMedia) => {
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => {
          if (c.status !== 'active' || !usesPenaltySheet(c)) return c;
          const log: Log = {
            id: uid('log'),
            side,
            at: new Date().toISOString(),
            day: todayKey(),
            amount: c.penaltyPerMiss ?? 0,
            note,
            photo: media?.photo || undefined,
            video: media?.video || undefined,
          };
          return { ...c, logs: [...c.logs, log] };
        });
      });
    },
    [],
  );

  const deleteLog = useCallback((challengeId: string, logId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) => {
        if (c.status !== 'active') return c;
        const target = c.logs.find((l) => l.id === logId);
        // Daily clips stay until the day is replaced; they cannot be deleted.
        if (!target || target.clip) return c;
        if (hasMedia(target)) void removeMedia(mediaOf(target));
        return { ...c, logs: c.logs.filter((l) => l.id !== logId) };
      });
    });
  }, []);

  const reviewLog = useCallback(
    (challengeId: string, logId: string, status: ReviewStatus | null) => {
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => {
          if (c.status !== 'active') return c;
          return {
            ...c,
            logs: c.logs.map((l) => {
              if (l.id !== logId) return l;
              const reactions = status === 'disputed' ? undefined : l.reactions;
              return {
                ...l,
                reactions,
                review: status
                  ? {
                      status,
                      by: l.side === ME ? rivalsOf(c)[0]?.id ?? ME : ME,
                      at: new Date().toISOString(),
                    }
                  : undefined,
              };
            }),
          };
        });
      });
    },
    [],
  );

  const setLogMedia = useCallback(
    (challengeId: string, logId: string, media: LogMedia | undefined) => {
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => {
          if (c.status !== 'active') return c;
          const target = c.logs.find((l) => l.id === logId);
          if (!target) return c;
          const nextPhoto = media?.photo || undefined;
          const nextVideo = media?.video || undefined;
          const removed: LogMedia = {};
          if (target.photo && target.photo !== nextPhoto) removed.photo = target.photo;
          if (target.video && target.video !== nextVideo) removed.video = target.video;
          if (removed.photo || removed.video) void removeMedia(removed);
          return {
            ...c,
            logs: c.logs.map((l) =>
              l.id === logId ? { ...l, photo: nextPhoto, video: nextVideo } : l,
            ),
          };
        });
      });
    },
    [],
  );

  const saveDailyClip = useCallback(
    (challengeId: string, side: Side, video: string, size?: ClipSize, day?: string) => {
      const now = todayKey();
      const target = day ?? now;
      const at = new Date().toISOString();
      const id = uid('log');
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => {
          const old = c.logs.filter((l) => l.clip === true && l.side === side && l.day === target);
          const next = withDailyClip(c, side, video, at, target, id, size, now);
          if (next === c) return c;
          // Drop the videos of replaced clips; local media only.
          const keep = new Set(next.logs.map((l) => l.video));
          for (const log of old) {
            if (log.video && log.video !== video && !keep.has(log.video)) {
              void removeMedia({ video: log.video });
            }
          }
          return next;
        });
      });
    },
    [],
  );

  const startDailyClipToday = useCallback((challengeId: string) => {
    const today = todayKey();
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) => withClipStartToday(c, today));
    });
  }, []);

  const saveClipSizes = useCallback((challengeId: string, sizes: Record<string, ClipSize>) => {
    if (Object.keys(sizes).length === 0) return;
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) => {
        let changed = false;
        const logs = c.logs.map((l) => {
          const size = l.clip === true ? sizes[l.id] : undefined;
          if (!size || (l.clipWidth === size.width && l.clipHeight === size.height)) return l;
          changed = true;
          return { ...l, clipWidth: size.width, clipHeight: size.height };
        });
        return changed ? { ...c, logs } : c;
      });
    });
  }, []);

  const setDailyClip = useCallback((challengeId: string, on: boolean) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) =>
        c.status === 'active' && !escalationEnabled(c) ? withDailyClipSwitch(c, on) : c,
      );
    });
  }, []);

  const setTracking = useCallback((challengeId: string, tracking: TrackingKind) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) =>
        c.status === 'active' && !escalationEnabled(c) ? withTrackingKind(c, tracking) : c,
      );
    });
  }, []);

  const setProof = useCallback((challengeId: string, proof: ProofLevel) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) =>
        c.status === 'active' && c.proof !== proof ? { ...c, proof } : c,
      );
    });
  }, []);

  const loseLife = useCallback((challengeId: string, side: Side, triggerIndex: number) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) => {
        if (c.status !== 'active' || !livesEnabled(c) || !c.lives) return c;
        if (!participantIds(c).includes(side)) return c;
        if (livesDecided(c).decided || remainingLives(c, side) <= 0) return c;
        const trigger = c.lives.triggers[triggerIndex];
        if (!trigger) return c;
        const loss: LifeLoss = {
          id: uid('life'),
          side,
          at: new Date().toISOString(),
          trigger,
        };
        return { ...c, lifeLosses: [...(c.lifeLosses ?? []), loss] };
      });
    });
  }, []);

  const toggleChecklistTask = useCallback(
    (challengeId: string, side: Side, taskId: string) => {
      const now = new Date().toISOString();
      const today = todayKey();
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => {
          if (c.status !== 'active' || c.tracking !== 'checklist') return c;
          if (!c.tasks.some((task) => task.id === taskId)) return c;
          const existing = checklistLogOf(c, side);
          const done = new Set(existing ? validTaskIds(c, existing.taskIds) : []);
          const wasDone = done.has(taskId);
          // Ticking a task needs proof when the challenge requires it. Unticking is always fine.
          if (!wasDone && c.proof === 'required' && !hasMedia(existing)) return c;
          if (wasDone) done.delete(taskId);
          else done.add(taskId);
          const taskIds = c.tasks.filter((task) => done.has(task.id)).map((task) => task.id);
          if (!existing) {
            const log: Log = { id: uid('log'), side, at: now, day: today, taskIds };
            return { ...c, logs: [...c.logs, log] };
          }
          if (taskIds.length === 0 && !hasMedia(existing)) {
            return { ...c, logs: c.logs.filter((l) => l.id !== existing.id) };
          }
          return {
            ...c,
            logs: c.logs.map((l) =>
              l.id === existing.id ? { ...l, taskIds, at: now, day: today } : l,
            ),
          };
        });
      });
    },
    [],
  );

  const setChecklistMedia = useCallback(
    (challengeId: string, side: Side, media: LogMedia | undefined) => {
      const now = new Date().toISOString();
      const today = todayKey();
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => {
          if (c.status !== 'active' || c.tracking !== 'checklist') return c;
          const existing = checklistLogOf(c, side);
          const nextPhoto = media?.photo || undefined;
          const nextVideo = media?.video || undefined;
          if (!existing) {
            if (!nextPhoto && !nextVideo) return c;
            const log: Log = {
              id: uid('log'),
              side,
              at: now,
              day: today,
              taskIds: [],
              photo: nextPhoto,
              video: nextVideo,
            };
            return { ...c, logs: [...c.logs, log] };
          }
          const removed: LogMedia = {};
          if (existing.photo && existing.photo !== nextPhoto) removed.photo = existing.photo;
          if (existing.video && existing.video !== nextVideo) removed.video = existing.video;
          if (removed.photo || removed.video) void removeMedia(removed);
          const done = validTaskIds(c, existing.taskIds);
          if (!nextPhoto && !nextVideo && done.length === 0) {
            return { ...c, logs: c.logs.filter((l) => l.id !== existing.id) };
          }
          return {
            ...c,
            logs: c.logs.map((l) =>
              l.id === existing.id ? { ...l, photo: nextPhoto, video: nextVideo } : l,
            ),
          };
        });
      });
    },
    [],
  );

  const joinChallenge = useCallback((challengeId: string, seatId: Side) => {
    if (seatId === ME) return;
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) => {
        if (c.status !== 'active') return c;
        if (!rivalsOf(c).some((r) => r.id === seatId)) return c;
        const swap = (s: Side): Side => (s === ME ? seatId : s === seatId ? ME : s);
        return {
          ...c,
          logs: c.logs.map((l) => ({
            ...l,
            side: swap(l.side),
            review: l.review ? { ...l.review, by: swap(l.review.by) } : undefined,
          })),
        };
      });
    });
  }, []);

  const reactToLog = useCallback(
    (challengeId: string, logId: string, key: ReactionKey) => {
      setState((prev) => {
        if (!prev) return prev;
        return updateChallenge(prev, challengeId, (c) => ({
          ...c,
          logs: c.logs.map((l) => {
            if (l.id !== logId || l.review?.status === 'disputed') return l;
            const next: Reactions = { ...(l.reactions ?? {}) };
            const current = next[key] ?? 0;
            if (current > 0) {
              if (current === 1) delete next[key];
              else next[key] = current - 1;
            } else {
              next[key] = 1;
            }
            return {
              ...l,
              reactions: Object.keys(next).length > 0 ? next : undefined,
            };
          }),
        }));
      });
    },
    [],
  );

  const setReminderTime = useCallback((challengeId: string, time: string) => {
    if (!isValidReminderTime(time)) return;
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) =>
        c.status === 'active' ? { ...c, reminderTime: time } : c,
      );
    });
  }, []);

  const setReminderEnabled = useCallback((challengeId: string, on: boolean) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) =>
        c.status === 'active'
          ? { ...c, reminderEnabled: on ? true : undefined }
          : c,
      );
    });
  }, []);

  const setWeeklyReminderEnabled = useCallback((on: boolean) => {
    setState((prev) => {
      if (!prev) return prev;
      if (on) return { ...prev, weeklyReminderEnabled: true };
      const next = { ...prev };
      delete next.weeklyReminderEnabled;
      return next;
    });
  }, []);

  const setWeeklyReminderTime = useCallback((time: string) => {
    if (!isValidReminderTime(time)) return;
    setState((prev) => (prev ? { ...prev, weeklyReminderTime: time } : prev));
  }, []);

  const buyFilmTier = useCallback((challengeId: string, tier: FilmTier) => {
    setState((prev) => {
      if (!prev) return prev;
      const purchases = withFilmTier(prev.purchases, challengeId, tier);
      return purchases === prev.purchases ? prev : { ...prev, purchases };
    });
  }, []);

  const buyWrapped = useCallback((challengeId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const purchases = withWrappedPremium(prev.purchases, challengeId);
      return purchases === prev.purchases ? prev : { ...prev, purchases };
    });
  }, []);

  const setTestAllPurchases = useCallback((on: boolean) => {
    setState((prev) => {
      if (!prev) return prev;
      const purchases = withTestAll(prev.purchases, on);
      return purchases === prev.purchases ? prev : { ...prev, purchases };
    });
  }, []);

  const resetPurchases = useCallback(() => {
    setState((prev) => {
      if (!prev?.purchases) return prev;
      const next = { ...prev };
      delete next.purchases;
      return next;
    });
  }, []);

  const setWrappedLook = useCallback(
    (challengeId: string, look: WrappedLook | undefined) => {
      if (!challengeId) return;
      const nextLook = normalizeWrappedLooks({ [challengeId]: look })?.[challengeId];
      // Releasing dropped photos is a side effect, so it stays outside the state updater.
      const kept = new Set(nextLook?.photos ?? []);
      for (const photo of state?.wrappedLooks?.[challengeId]?.photos ?? []) {
        if (!kept.has(photo)) void removeMedia({ photo });
      }
      setState((prev) => {
        if (!prev) return prev;
        const wrappedLooks = { ...(prev.wrappedLooks ?? {}) };
        if (nextLook) wrappedLooks[challengeId] = nextLook;
        else delete wrappedLooks[challengeId];
        const next = { ...prev };
        if (Object.keys(wrappedLooks).length > 0) next.wrappedLooks = wrappedLooks;
        else delete next.wrappedLooks;
        return next;
      });
    },
    [state],
  );

  const completeOnboarding = useCallback(() => {
    setState((prev) => (prev ? { ...prev, onboardingDone: true } : prev));
  }, []);

  const toggleStarterTask = useCallback((challengeId: string, taskId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) => {
        if (c.status !== 'active' || c.type === 'points') return c;
        if (!c.tasks.some((task) => task.id === taskId)) return c;
        const done = c.starterDone ?? [];
        const next = done.includes(taskId)
          ? done.filter((id) => id !== taskId)
          : [...done, taskId];
        return { ...c, starterDone: next.length > 0 ? next : undefined };
      });
    });
  }, []);

  const finishChallenge = useCallback((challengeId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) =>
        c.status === 'active'
          ? { ...c, status: 'finished', finishedAt: new Date().toISOString() }
          : c,
      );
    });
  }, []);

  const archiveChallenge = useCallback((challengeId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) =>
        c.status === 'finished' && !c.archivedAt
          ? { ...c, archivedAt: new Date().toISOString() }
          : c,
      );
    });
  }, []);

  const restoreChallenge = useCallback((challengeId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      return updateChallenge(prev, challengeId, (c) => {
        if (!c.archivedAt) return c;
        const next = { ...c };
        delete next.archivedAt;
        return next;
      });
    });
  }, []);

  const resetDemo = useCallback(() => {
    void clearStoredMedia();
    setState((prev) => {
      const fresh = freshState(prev?.lang ?? 'de', prev?.meName ?? DEFAULT_NAME);
      if (!prev) return { ...fresh, onboardingDone: true };
      // All stored media is gone, so photos in Wrapped looks would point to
      // nothing. Purchases belong to the old challenges and go with them.
      const next: AppState = {
        ...prev,
        selectedId: fresh.selectedId,
        challenges: fresh.challenges,
        onboardingDone: true,
      };
      delete next.purchases;
      delete next.wrappedLooks;
      return next;
    });
  }, []);

  const getBackupState = useCallback((): AppState => {
    if (state) return state;
    return freshState();
  }, [state]);

  const importState = useCallback((next: AppState) => {
    const normalized = normalizeAppState(next);
    if (normalized) setState(normalized);
  }, []);

  const value = useMemo<Store | null>(() => {
    if (!state) return null;
    return {
      ready: true,
      lang: state.lang,
      theme: state.theme,
      meName: state.meName,
      selectedId: state.selectedId,
      challenges: state.challenges,
      drafts: state.drafts ?? [],
      language: state.language,
      onboardingDone: state.onboardingDone,
      weeklyReminderEnabled: state.weeklyReminderEnabled === true,
      weeklyReminderTime: state.weeklyReminderTime,
      purchases: state.purchases ?? {},
      wrappedLooks: state.wrappedLooks ?? {},
      setLang,
      setTheme,
      setMeName,
      setSelected,
      createChallenge,
      saveDraft,
      deleteDraft,
      createLanguage,
      learnLanguageToday,
      addLanguageFriends,
      markLanguageReview,
      resetLanguage,
      switchLanguage,
      toggleTask,
      addValueLog,
      addPenaltyLog,
      deleteLog,
      reviewLog,
      reactToLog,
      setLogMedia,
      saveDailyClip,
      startDailyClipToday,
      saveClipSizes,
      setDailyClip,
      setTracking,
      setProof,
      loseLife,
      toggleChecklistTask,
      setChecklistMedia,
      setReminderTime,
      setReminderEnabled,
      setWeeklyReminderEnabled,
      setWeeklyReminderTime,
      buyFilmTier,
      buyWrapped,
      setTestAllPurchases,
      resetPurchases,
      setWrappedLook,
      completeOnboarding,
      toggleStarterTask,
      joinChallenge,
      finishChallenge,
      archiveChallenge,
      restoreChallenge,
      resetDemo,
      getBackupState,
      importState,
    };
  }, [
    state,
    setLang,
    setTheme,
    setMeName,
    setSelected,
    createChallenge,
    saveDraft,
    deleteDraft,
    createLanguage,
    learnLanguageToday,
    addLanguageFriends,
    markLanguageReview,
    resetLanguage,
    switchLanguage,
    toggleTask,
    addValueLog,
    addPenaltyLog,
    deleteLog,
    reviewLog,
    reactToLog,
    setLogMedia,
    saveDailyClip,
    startDailyClipToday,
    saveClipSizes,
    setDailyClip,
    setTracking,
    setProof,
    loseLife,
    toggleChecklistTask,
    setChecklistMedia,
    setReminderTime,
    setReminderEnabled,
    setWeeklyReminderEnabled,
    setWeeklyReminderTime,
    buyFilmTier,
    buyWrapped,
    setTestAllPurchases,
    resetPurchases,
    setWrappedLook,
    completeOnboarding,
    toggleStarterTask,
    joinChallenge,
    finishChallenge,
    archiveChallenge,
    restoreChallenge,
    resetDemo,
    getBackupState,
    importState,
  ]);

  if (!value) {
    return (
      <StoreContext.Provider
        value={{
          ready: false,
          lang: 'de',
          theme: 'system',
          meName: DEFAULT_NAME,
          selectedId: null,
          challenges: [],
          drafts: [],
          language: undefined,
          onboardingDone: true,
          weeklyReminderEnabled: false,
          weeklyReminderTime: undefined,
          purchases: {},
          wrappedLooks: {},
          setLang,
          setTheme,
          setMeName,
          setSelected,
          createChallenge,
          saveDraft,
          deleteDraft,
          createLanguage,
          learnLanguageToday,
          addLanguageFriends,
          markLanguageReview,
          resetLanguage,
          switchLanguage,
          toggleTask,
          addValueLog,
          addPenaltyLog,
          deleteLog,
          reviewLog,
          reactToLog,
          setLogMedia,
          saveDailyClip,
          startDailyClipToday: () => {},
          saveClipSizes: () => {},
          setDailyClip,
          setTracking,
          setProof,
          loseLife,
          toggleChecklistTask,
          setChecklistMedia,
          setReminderTime,
          setReminderEnabled,
          setWeeklyReminderEnabled,
          setWeeklyReminderTime,
          buyFilmTier,
          buyWrapped,
          setTestAllPurchases,
          resetPurchases,
          setWrappedLook,
          completeOnboarding,
          toggleStarterTask,
          joinChallenge,
          finishChallenge,
          archiveChallenge,
          restoreChallenge,
          resetDemo,
          getBackupState,
          importState,
        }}
      >
        {children}
      </StoreContext.Provider>
    );
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside AppProvider');
  return ctx;
}

export function useT(): Translate {
  const { lang } = useStore();
  return useCallback<Translate>((key, vars) => translate(lang, key, vars), [lang]);
}

export function useLoc(): (text: LocalText | undefined | null) => string {
  const { lang } = useStore();
  return useCallback((text: LocalText | undefined | null) => loc(text, lang), [lang]);
}
