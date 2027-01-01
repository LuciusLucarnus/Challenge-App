import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { dayKey } from './date';
import { mergeLanguageCourses } from './language';
import { participantIds } from './players';
import { normalizeAppState, STATE_VERSION } from './state';
import type { AppState, LifeLoss, SecretLanguage } from './types';

export const BACKUP_APP = 'duell';
export const BACKUP_KIND = 'duell-backup';
/** Schema version written into every backup and accepted when reading. */
export const BACKUP_VERSION = STATE_VERSION;

export interface BackupSummary {
  /** Schema version found in the backup file. */
  schemaVersion: number;
  challenges: number;
  entries: number;
  archived: number;
  withLives: number;
  lifeLosses: number;
  /** Daily 10-second clips across all challenges. */
  clips: number;
  /** Active secret language course, if any. */
  language: { title: string; language: SecretLanguage; learned: number } | null;
  lang: AppState['lang'];
  theme: AppState['theme'];
  meName: string;
}

export type BackupError = 'invalid-json' | 'not-backup' | 'version' | 'corrupt';

export type ImportResult =
  | { ok: true; state: AppState; summary: BackupSummary }
  | { ok: false; error: BackupError };

export function backupSummary(state: AppState): BackupSummary {
  return {
    schemaVersion: BACKUP_VERSION,
    challenges: state.challenges.length,
    entries: state.challenges.reduce((n, c) => n + c.logs.length, 0),
    archived: state.challenges.filter((c) => !!c.archivedAt).length,
    withLives: state.challenges.filter((c) => !!c.lives).length,
    lifeLosses: state.challenges.reduce((n, c) => n + (c.lifeLosses?.length ?? 0), 0),
    clips: state.challenges.reduce(
      (n, c) => n + c.logs.filter((l) => l.clip === true).length,
      0,
    ),
    language: state.language
      ? {
          title: state.language.title,
          language: state.language.language,
          learned:
            state.language.members.find((member) => member.id === 'me')?.learnedDays
              .length ?? 0,
        }
      : null,
    lang: state.lang,
    theme: state.theme,
    meName: state.meName,
  };
}

/** Everything the app stores locally, wrapped in a small envelope. */
export function serializeBackup(state: AppState): string {
  return JSON.stringify(
    {
      app: BACKUP_APP,
      kind: BACKUP_KIND,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      state: { ...state, version: STATE_VERSION },
    },
    null,
    2,
  );
}

export function backupFileName(now = new Date()): string {
  return `duell-backup-${dayKey(now)}.json`;
}

export function parseBackup(text: string): ImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'invalid-json' };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'not-backup' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== BACKUP_APP || obj.kind !== BACKUP_KIND) {
    return { ok: false, error: 'not-backup' };
  }
  // The envelope carries the backup schema version. Older backups stay
  // readable and are filled with defaults by normalizeAppState.
  if (
    typeof obj.version !== 'number' ||
    !Number.isInteger(obj.version) ||
    obj.version < 1
  ) {
    return { ok: false, error: 'corrupt' };
  }
  if (obj.version > BACKUP_VERSION) {
    return { ok: false, error: 'version' };
  }
  const state = normalizeAppState(obj.state);
  if (!state) return { ok: false, error: 'corrupt' };
  return {
    ok: true,
    state,
    summary: { ...backupSummary(state), schemaVersion: obj.version },
  };
}

export type ExportOutcome =
  | { ok: true; method: 'download' | 'share'; fileName: string }
  | { ok: false; reason: 'error' };

/**
 * Web downloads the JSON file directly. Native writes it to the cache folder
 * and opens the system share sheet so it can be stored or sent.
 */
export async function exportBackupFile(state: AppState): Promise<ExportOutcome> {
  try {
    const json = serializeBackup(state);
    const fileName = backupFileName();
    if (Platform.OS === 'web') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // already gone
        }
      }, 1500);
      return { ok: true, method: 'download', fileName };
    }
    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.create({ overwrite: true });
    await file.write(json);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        UTI: 'public.json',
        dialogTitle: fileName,
      });
      return { ok: true, method: 'share', fileName };
    }
    return { ok: false, reason: 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export interface MergeOutcome {
  ok: true;
  state: AppState;
  /** Challenges from the backup that were not on this device yet. */
  addedChallenges: number;
  /** New entries from the backup: on new and on existing challenges. */
  addedEntries: number;
  /** Existing challenges that received missing entries or lives. */
  updatedChallenges: number;
  /** Backup challenges that already were complete on this device. */
  skipped: number;
  /** Drafts from the backup that were not on this device yet. */
  addedDrafts: number;
  /** True when the backup brought the secret language course. */
  addedLanguage: boolean;
  /** New learned secret language days that came from the backup. */
  addedLanguageDays: number;
}

/**
 * Adds what the backup has and this device does not: whole challenges that
 * are missing, plus missing entries and lost lives on challenges that exist
 * here. Entries are matched by id, so merging the same backup twice never
 * creates duplicates. Local settings and local entries stay untouched.
 * Invite codes are made unique again when two challenges share one.
 */
export function mergeBackupState(
  local: AppState,
  incoming: AppState,
): MergeOutcome | { ok: false; error: 'corrupt' } {
  let addedChallenges = 0;
  let addedEntries = 0;
  let updatedChallenges = 0;
  let skipped = 0;
  let addedDrafts = 0;
  let addedLanguage = false;
  let addedLanguageDays = 0;
  const indexById = new Map(local.challenges.map((c, i) => [c.id, i]));
  const merged = local.challenges.map((c) => ({ ...c }));

  for (const inc of incoming.challenges) {
    const idx = indexById.get(inc.id);
    if (idx === undefined) {
      merged.push(inc);
      addedChallenges += 1;
      addedEntries += inc.logs.length;
      continue;
    }
    const cur = merged[idx];
    const sides = new Set(participantIds(cur));
    const logIds = new Set(cur.logs.map((l) => l.id));
    // One clip per player and day: a local clip wins over a clip from the backup.
    const clipKeys = new Set(
      cur.logs.filter((l) => l.clip === true).map((l) => `${l.side}|${l.day}`),
    );
    const newLogs = inc.logs.filter((l) => {
      if (logIds.has(l.id) || !sides.has(l.side)) return false;
      if (l.review && !sides.has(l.review.by)) return false;
      if (l.clip === true) {
        const key = `${l.side}|${l.day}`;
        if (clipKeys.has(key)) return false;
        clipKeys.add(key);
      }
      return true;
    });
    let newLosses: LifeLoss[] = [];
    if (cur.lives && inc.lifeLosses && inc.lifeLosses.length > 0) {
      const lossIds = new Set((cur.lifeLosses ?? []).map((l) => l.id));
      newLosses = inc.lifeLosses.filter((l) => !lossIds.has(l.id) && sides.has(l.side));
    }
    if (newLogs.length === 0 && newLosses.length === 0) {
      skipped += 1;
      continue;
    }
    merged[idx] = {
      ...cur,
      logs: [...cur.logs, ...newLogs],
      lifeLosses:
        newLosses.length > 0 ? [...(cur.lifeLosses ?? []), ...newLosses] : cur.lifeLosses,
    };
    updatedChallenges += 1;
    addedEntries += newLogs.length;
  }

  // Drafts merge by id. Local drafts stay untouched, missing ones are added.
  const localDrafts = local.drafts ?? [];
  const draftIds = new Set(localDrafts.map((d) => d.id));
  const mergedDrafts = [...localDrafts];
  for (const draft of incoming.drafts ?? []) {
    if (draftIds.has(draft.id)) continue;
    draftIds.add(draft.id);
    mergedDrafts.push(draft);
    addedDrafts += 1;
  }

  // Secret language: a missing course is taken over, the same course gains
  // missing learned days. A different local course stays untouched.
  const languageMerge = mergeLanguageCourses(local.language, incoming.language);
  addedLanguage = languageMerge.addedCourse;
  addedLanguageDays = languageMerge.addedDays;

  const state = normalizeAppState({
    ...local,
    challenges: merged,
    drafts: mergedDrafts,
    language: languageMerge.language,
  });
  if (!state) return { ok: false, error: 'corrupt' };
  return {
    ok: true,
    state,
    addedChallenges,
    addedEntries,
    updatedChallenges,
    skipped,
    addedDrafts,
    addedLanguage,
    addedLanguageDays,
  };
}

export type PickBackupResult =
  | { ok: true; text: string; name: string }
  | { ok: false; reason: 'cancelled' | 'error' };

/**
 * Lets the user choose any file and reads it as text. The caller decides
 * whether the file is valid, so a broken or wrong file gets a clear error
 * instead of being hidden by the file filter.
 */
export async function pickTextFile(): Promise<PickBackupResult> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
      base64: false,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { ok: false, reason: 'cancelled' };
    }
    const asset = result.assets[0];
    if (Platform.OS === 'web') {
      const webFile = (asset as { file?: { text: () => Promise<string> } }).file;
      const text = webFile
        ? await webFile.text()
        : await (await fetch(asset.uri)).text();
      return { ok: true, text, name: asset.name };
    }
    const text = await new File(asset.uri).text();
    return { ok: true, text, name: asset.name };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/** Backup import keeps its old name. */
export const pickBackupFile = pickTextFile;
