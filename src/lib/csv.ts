import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { loc, Translate } from './i18n';
import { ME, playerName } from './players';
import { entryValue, validTaskIds } from './tracking';
import { Challenge, Lang } from './types';

/**
 * One CSV field following RFC 4180: fields with comma, quote or line break
 * are wrapped in double quotes, and inner double quotes are doubled.
 */
export function csvEscape(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Plain number for CSV: dot decimal, no thousands separator, max 2 decimals. */
export function csvNumber(value: number): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return String(rounded === 0 ? 0 : rounded);
}

export function csvFileName(year: number): string {
  return `duell-eintraege-${year}.csv`;
}

export interface CsvData {
  /** Complete file content with UTF-8 BOM and CRLF line endings. */
  csv: string;
  rows: number;
}

export interface CsvOptions {
  year: number;
  lang: Lang;
  meName: string;
  t: Translate;
}

/**
 * All entries of one calendar year as CSV, oldest first.
 * Columns: date, challenge, player, value, note, status.
 */
export function buildEntriesCsv(challenges: Challenge[], opts: CsvOptions): CsvData {
  const { year, lang, meName, t } = opts;
  const prefix = `${year}-`;
  const entries: {
    day: string;
    at: string;
    order: number;
    title: string;
    player: string;
    value: number;
    note: string;
    status: string;
  }[] = [];

  challenges.forEach((c, order) => {
    const title = loc(c.title, lang);
    for (const log of c.logs) {
      if (!log.day.startsWith(prefix)) continue;
      // Checklist entries carry the number of ticked tasks as their value.
      const value =
        c.tracking === 'checklist'
          ? validTaskIds(c, log.taskIds).length
          : entryValue(c, log);
      const status =
        log.review?.status === 'confirmed'
          ? t('csvStatusConfirmed')
          : log.review?.status === 'disputed'
            ? t('csvStatusDisputed')
            : t('csvStatusOpen');
      entries.push({
        day: log.day,
        at: log.at,
        order,
        title,
        player: log.side === ME ? meName : playerName(c, log.side, meName),
        value,
        note: log.note ? loc(log.note, lang) : '',
        status,
      });
    }
  });

  entries.sort(
    (a, b) => a.day.localeCompare(b.day) || a.at.localeCompare(b.at) || a.order - b.order,
  );

  const header = [
    t('csvColDate'),
    t('csvColChallenge'),
    t('csvColPlayer'),
    t('csvColValue'),
    t('csvColNote'),
    t('csvColStatus'),
  ];
  const lines = [header.map(csvEscape).join(',')];
  for (const e of entries) {
    lines.push(
      [e.day, e.title, e.player, csvNumber(e.value), e.note, e.status]
        .map(csvEscape)
        .join(','),
    );
  }
  return { csv: `\uFEFF${lines.join('\r\n')}\r\n`, rows: entries.length };
}

export type CsvOutcome =
  | { ok: true; method: 'download' | 'share'; fileName: string; rows: number }
  | { ok: false; reason: 'empty' | 'error' };

/**
 * Web downloads the CSV file directly. Native writes it to the cache folder
 * and opens the system share sheet so it can be stored or sent.
 */
export async function exportEntriesCsv(
  challenges: Challenge[],
  opts: CsvOptions,
): Promise<CsvOutcome> {
  try {
    const { csv, rows } = buildEntriesCsv(challenges, opts);
    if (rows === 0) return { ok: false, reason: 'empty' };
    const fileName = csvFileName(opts.year);
    if (Platform.OS === 'web') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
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
      return { ok: true, method: 'download', fileName, rows };
    }
    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.create({ overwrite: true });
    await file.write(csv);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
        dialogTitle: fileName,
      });
      return { ok: true, method: 'share', fileName, rows };
    }
    return { ok: false, reason: 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
