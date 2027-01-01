import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { WeeklyReminderCard } from '@/components/WeeklyReminderCard';
import {
  Avatar,
  Button,
  Card,
  FieldLabel,
  IoniconName,
  SectionLabel,
  Sheet,
  Toggle,
  useInputStyle,
} from '@/components/ui';
import {
  BACKUP_VERSION,
  BackupError,
  BackupSummary,
  exportBackupFile,
  mergeBackupState,
  parseBackup,
  pickBackupFile,
} from '@/lib/backup';
import { todayKey } from '@/lib/date';
import { loc, TKey } from '@/lib/i18n';
import {
  COURSE_DAYS,
  SECRET_LANGUAGES,
  courseDay,
  learnedCount,
} from '@/lib/language';
import { remindersSupported } from '@/lib/reminders';
import { purchaseCounts } from '@/lib/purchases';
import { formatAmount, profileStats } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import {
  radius,
  ThemeColors,
  useColors,
  useTheme,
  useThemedStyles,
} from '@/lib/theme';
import { AppState, Lang, SecretLanguage, ThemePref } from '@/lib/types';

const LANGUAGES: { code: Lang; label: string }[] = [
  { code: 'de', label: 'Deutsch' },
  { code: 'en', label: 'English' },
];

const THEMES: { value: ThemePref; labelKey: TKey; icon: IoniconName }[] = [
  { value: 'system', labelKey: 'themeSystem', icon: 'phone-portrait-outline' },
  { value: 'light', labelKey: 'themeLight', icon: 'sunny-outline' },
  { value: 'dark', labelKey: 'themeDark', icon: 'moon-outline' },
];

const BACKUP_ERROR_KEY: Record<'pick' | BackupError, TKey> = {
  pick: 'backupErrPick',
  'invalid-json': 'backupErrInvalidJson',
  'not-backup': 'backupErrNotBackup',
  version: 'backupErrVersion',
  corrupt: 'backupErrCorrupt',
};

export default function ProfileScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const inputStyle = useInputStyle();
  const { pref: themePref, setPref: setThemePref } = useTheme();
  const router = useRouter();
  const {
    lang,
    meName,
    setLang,
    setMeName,
    challenges,
    resetDemo,
    getBackupState,
    importState,
    language,
    resetLanguage,
    switchLanguage,
    purchases,
    setTestAllPurchases,
    resetPurchases,
  } = useStore();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [nameDraft, setNameDraft] = useState(meName);
  const [savedFlash, setSavedFlash] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [purchasesReset, setPurchasesReset] = useState(false);
  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [languageResetOpen, setLanguageResetOpen] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<SecretLanguage | null>(null);
  const [switchConfirmOpen, setSwitchConfirmOpen] = useState(false);
  const [exportResult, setExportResult] = useState<
    { ok: true; fileName: string } | { ok: false } | null
  >(null);
  const [importError, setImportError] = useState<'pick' | BackupError | null>(null);
  const [pendingBackup, setPendingBackup] = useState<{
    state: AppState;
    summary: BackupSummary;
  } | null>(null);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<
    | { kind: 'replaced'; summary: BackupSummary }
    | {
        kind: 'merged';
        addedChallenges: number;
        addedEntries: number;
        updatedChallenges: number;
        addedDrafts: number;
        addedLanguage: boolean;
        addedLanguageDays: number;
      }
    | null
  >(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const dirty = nameDraft.trim().length > 0 && nameDraft.trim() !== meName;

  const saveName = () => {
    if (!dirty) return;
    const clean = nameDraft.trim();
    setMeName(clean);
    setNameDraft(clean);
    setSavedFlash(true);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setSavedFlash(false), 2000);
  };

  const onExport = async () => {
    setImportError(null);
    setImportNotice(null);
    setExportResult(null);
    const result = await exportBackupFile(getBackupState());
    setExportResult(result.ok ? { ok: true, fileName: result.fileName } : { ok: false });
  };

  const onImport = async () => {
    setImportError(null);
    setImportNotice(null);
    setExportResult(null);
    setReplaceOpen(false);
    const picked = await pickBackupFile();
    if (!picked.ok) {
      if (picked.reason === 'error') setImportError('pick');
      return;
    }
    const parsed = parseBackup(picked.text);
    if (!parsed.ok) {
      setImportError(parsed.error);
      return;
    }
    setPendingBackup({ state: parsed.state, summary: parsed.summary });
  };

  // Adds challenges that are not on this device yet; local settings stay.
  const onMerge = () => {
    if (!pendingBackup) return;
    const outcome = mergeBackupState(getBackupState(), pendingBackup.state);
    if (!outcome.ok) {
      setImportError('corrupt');
      setPendingBackup(null);
      return;
    }
    importState(outcome.state);
    setImportNotice({
      kind: 'merged',
      addedChallenges: outcome.addedChallenges,
      addedEntries: outcome.addedEntries,
      updatedChallenges: outcome.updatedChallenges,
      addedDrafts: outcome.addedDrafts,
      addedLanguage: outcome.addedLanguage,
      addedLanguageDays: outcome.addedLanguageDays,
    });
    setPendingBackup(null);
  };

  const confirmReplace = () => {
    if (!pendingBackup) return;
    importState(pendingBackup.state);
    setNameDraft(pendingBackup.state.meName);
    setImportNotice({ kind: 'replaced', summary: pendingBackup.summary });
    setReplaceOpen(false);
    setPendingBackup(null);
  };

  const backupLangLabel = (code: string) => (code === 'en' ? 'English' : 'Deutsch');
  const backupThemeLabel = (theme: string) =>
    theme === 'light' ? t('themeLight') : theme === 'dark' ? t('themeDark') : t('themeSystem');

  const stats = profileStats(challenges);
  const streakValue =
    stats.bestStreak === 1
      ? t('streakDayOne')
      : t('streakDays', { n: stats.bestStreak });
  const leadValue = stats.longestLead
    ? formatAmount(stats.longestLead.challenge, stats.longestLead.gap, lang)
    : '–';
  const leadChallenge = stats.longestLead
    ? loc(stats.longestLead.challenge.title, lang)
    : '';
  const year = new Date().getFullYear();
  const languageLabelOf = (code: SecretLanguage) =>
    t(code === 'es' ? 'languageNameEs' : 'languageNameEn');
  const languageMe = language?.members.find((member) => member.id === 'me');
  const languageLearned = learnedCount(languageMe?.learnedDays ?? []);
  const languageDayShown = language
    ? Math.min(COURSE_DAYS, Math.max(1, courseDay(language.startDate, todayKey())))
    : 1;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 20,
          paddingBottom: 36,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.h1}>{t('profileTitle')}</Text>

        <Card style={{ marginTop: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Avatar name={nameDraft || meName} side="me" size={54} />
            <View style={{ flex: 1 }}>
              <FieldLabel>{t('yourName')}</FieldLabel>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder={t('yourName')}
                placeholderTextColor={colors.faint}
                selectionColor={colors.me}
                style={inputStyle}
                maxLength={20}
                onSubmitEditing={saveName}
                returnKeyType="done"
              />
            </View>
          </View>
          {dirty ? (
            <Button
              label={t('save')}
              icon="checkmark"
              small
              onPress={saveName}
              style={{ marginTop: 12, alignSelf: 'flex-start' }}
            />
          ) : null}
          {savedFlash ? <Text style={styles.saved}>{t('saved')}</Text> : null}
        </Card>

        <Card style={styles.statsCard}>
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{stats.active}</Text>
              <Text style={styles.statLabel}>{t('statActive')}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statValue}>{stats.finished}</Text>
              <Text style={styles.statLabel}>{t('statFinished')}</Text>
            </View>
          </View>
          <View style={styles.statsRule} />
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{stats.entries}</Text>
              <Text style={styles.statLabel}>{t('statEntries')}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statValue}>{streakValue}</Text>
              <Text style={styles.statLabel}>{t('statBestStreak')}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statValue}>{leadValue}</Text>
              <Text style={styles.statLabel}>{t('statLongestLead')}</Text>
              {leadChallenge ? (
                <Text style={styles.statCaption}>{leadChallenge}</Text>
              ) : null}
            </View>
          </View>
        </Card>

        <Card
          onPress={() => router.push('/year')}
          accessibilityLabel={`${t('yearTitle', { year })}. ${t('yearLinkSub')}`}
          testID="open-year"
          style={styles.yearCard}
        >
          <View style={styles.yearIcon}>
            <Ionicons name="calendar" size={20} color={colors.coral} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.yearTitle}>{t('yearTitle', { year })}</Text>
            <Text style={styles.yearSub}>{t('yearLinkSub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.faint} />
        </Card>

        <Card
          onPress={() => router.push('/compare')}
          accessibilityLabel={`${t('h2hTitle')}. ${t('h2hLinkSub')}`}
          testID="open-compare"
          style={styles.yearCard}
        >
          <View style={[styles.yearIcon, { backgroundColor: colors.rivalSoft }]}>
            <Ionicons name="people" size={20} color={colors.rival} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.yearTitle}>{t('h2hTitle')}</Text>
            <Text style={styles.yearSub}>{t('h2hLinkSub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.faint} />
        </Card>

        <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
          {t('language')}
        </SectionLabel>
        <View style={{ gap: 8 }}>
          {LANGUAGES.map(({ code, label }) => {
            const active = lang === code;
            return (
              <Pressable
                key={code}
                onPress={() => setLang(code)}
                accessibilityRole="button"
                accessibilityLabel={label}
                aria-pressed={active}
                accessibilityState={{ selected: active }}
                testID={`lang-${code}`}
                style={({ pressed }) => [
                  styles.langCard,
                  active && styles.langCardActive,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <View style={[styles.langCode, active && { backgroundColor: colors.me }]}>
                  <Text
                    style={[
                      styles.langCodeText,
                      active && { color: colors.meText },
                    ]}
                  >
                    {code.toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.langLabel, active && { color: colors.text }]}>
                  {label}
                </Text>
                {active ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.me} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.hint}>{t('languageHint')}</Text>

        <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
          {t('appearanceSection')}
        </SectionLabel>
        <View style={styles.themeRow}>
          {THEMES.map(({ value, labelKey, icon }) => {
            const active = themePref === value;
            const label = t(labelKey);
            return (
              <Pressable
                key={value}
                onPress={() => setThemePref(value)}
                accessibilityRole="button"
                accessibilityLabel={label}
                aria-pressed={active}
                accessibilityState={{ selected: active }}
                testID={`theme-${value}`}
                style={({ pressed }) => [
                  styles.themeCard,
                  active && styles.langCardActive,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <View style={styles.themeCardTop}>
                  <Ionicons name={icon} size={20} color={active ? colors.me : colors.muted} />
                  {active ? (
                    <Ionicons name="checkmark-circle" size={17} color={colors.me} />
                  ) : null}
                </View>
                <Text style={[styles.themeLabel, active && { color: colors.text }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.hint} testID="theme-hint">
          {t('themeHint')}
        </Text>

        <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
          {t('remindersSection')}
        </SectionLabel>
        <Card>
          <View style={styles.reminderRow}>
            <View style={styles.reminderIcon}>
              <Ionicons name="notifications-outline" size={20} color={colors.me} />
            </View>
            <Text style={styles.reminderTitle}>{t('remindersPerChallenge')}</Text>
          </View>
          <Text testID="reminders-hint" style={styles.reminderHint}>
            {t('remindersPerChallengeHint')}
          </Text>
          {!remindersSupported ? (
            <Text testID="reminders-web" style={styles.reminderHint}>
              {t('remindersWeb')}
            </Text>
          ) : null}
        </Card>
        <WeeklyReminderCard />

        <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
          {t('importSection')}
        </SectionLabel>
        <Card
          onPress={() => router.push('/import')}
          accessibilityLabel={`${t('importOpen')}. ${t('profileImportSub')}`}
          testID="open-import-profile"
          style={styles.yearCard}
        >
          <View style={[styles.yearIcon, { backgroundColor: colors.meSoft }]}>
            <Ionicons name="download-outline" size={20} color={colors.me} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.yearTitle}>{t('importOpen')}</Text>
            <Text style={styles.yearSub}>{t('profileImportSub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.faint} />
        </Card>

        <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
          {t('languageSettingsSection')}
        </SectionLabel>
        <Card testID="language-settings-card">
          {language ? (
            <>
              <View style={styles.reminderRow}>
                <View
                  style={[
                    styles.reminderIcon,
                    {
                      backgroundColor: colors.customSoft,
                      borderWidth: 1,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Ionicons name="chatbubbles-outline" size={20} color={colors.custom} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.reminderTitle}>{language.title}</Text>
                  <Text style={styles.languageStatus} testID="language-settings-status">
                    {t('languageSettingsActive', {
                      language: languageLabelOf(language.language),
                      day: languageDayShown,
                      learned: languageLearned,
                    })}
                  </Text>
                </View>
              </View>
              <View style={{ gap: 8, marginTop: 12 }}>
                <Button
                  label={t('languageOpenCourse')}
                  icon="arrow-forward"
                  variant="secondary"
                  small
                  onPress={() => router.push('/language')}
                  testID="language-settings-open"
                />
                <Button
                  label={t('languageSettingsSwitch')}
                  icon="swap-horizontal"
                  variant="secondary"
                  small
                  onPress={() => setLangPickerOpen(true)}
                  testID="language-settings-switch"
                />
                <Button
                  label={t('languageSettingsReset')}
                  icon="trash-outline"
                  variant="danger"
                  small
                  onPress={() => setLanguageResetOpen(true)}
                  testID="language-settings-reset"
                />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.backupHint} testID="language-settings-none">
                {t('languageSettingsNone')}
              </Text>
              <Button
                label={t('languageSettingsStart')}
                icon="add"
                variant="secondary"
                onPress={() => router.push('/language/new')}
                testID="language-settings-start"
                style={{ marginTop: 12 }}
              />
            </>
          )}
        </Card>

        <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
          {t('backupSection')}
        </SectionLabel>
        <Card>
          <Text style={styles.backupHint}>{t('backupHint')}</Text>
          <Button
            label={t('backupExport')}
            icon="download-outline"
            variant="secondary"
            onPress={onExport}
            testID="backup-export"
            style={{ marginTop: 12 }}
          />
          <Button
            label={t('backupImport')}
            icon="folder-open-outline"
            variant="secondary"
            onPress={onImport}
            testID="backup-import"
            style={{ marginTop: 8 }}
          />
          {exportResult?.ok ? (
            <Text style={styles.backupOk} testID="backup-export-info">
              {t('backupExported', { file: exportResult.fileName })}
            </Text>
          ) : null}
          {exportResult && !exportResult.ok ? (
            <Text style={styles.backupErr} testID="backup-export-error">
              {t('backupExportError')}
            </Text>
          ) : null}
          {importNotice?.kind === 'replaced' ? (
            <Text style={styles.backupOk} testID="backup-success">
              {t('backupImported', {
                challenges: importNotice.summary.challenges,
                entries: importNotice.summary.entries,
              })}
            </Text>
          ) : null}
          {importNotice?.kind === 'merged' ? (
            <Text style={styles.backupOk} testID="backup-merged">
              {(() => {
                const parts: string[] = [];
                if (importNotice.addedChallenges > 0) {
                  parts.push(
                    importNotice.addedChallenges === 1
                      ? t('backupMergedChallengesOne')
                      : t('backupMergedChallengesMany', { n: importNotice.addedChallenges }),
                  );
                }
                if (importNotice.addedEntries > 0) {
                  parts.push(
                    importNotice.addedEntries === 1
                      ? t('backupMergedEntriesOne')
                      : t('backupMergedEntriesMany', { n: importNotice.addedEntries }),
                  );
                }
                if (importNotice.updatedChallenges > 0) {
                  parts.push(
                    importNotice.updatedChallenges === 1
                      ? t('backupMergedUpdatedOne')
                      : t('backupMergedUpdatedMany', { n: importNotice.updatedChallenges }),
                  );
                }
                if (importNotice.addedDrafts > 0) {
                  parts.push(
                    importNotice.addedDrafts === 1
                      ? t('backupMergedDraftsOne')
                      : t('backupMergedDraftsMany', { n: importNotice.addedDrafts }),
                  );
                }
                if (importNotice.addedLanguage && importNotice.addedLanguageDays === 0) {
                  parts.push(t('backupMergedLanguage'));
                }
                if (importNotice.addedLanguageDays > 0) {
                  parts.push(
                    importNotice.addedLanguageDays === 1
                      ? t('backupMergedLanguageDaysOne')
                      : t('backupMergedLanguageDaysMany', { n: importNotice.addedLanguageDays }),
                  );
                }
                return parts.length === 0
                  ? t('backupMergedNothing')
                  : t('backupMerged', { parts: parts.join(', ') });
              })()}
            </Text>
          ) : null}
          {importError ? (
            <View style={styles.backupErrorBox} testID="backup-error">
              <Ionicons name="alert-circle" size={17} color={colors.danger} />
              <Text style={styles.backupErrText}>{t(BACKUP_ERROR_KEY[importError])}</Text>
            </View>
          ) : null}
        </Card>

        <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
          {t('testPurchasesSection')}
        </SectionLabel>
        <Card testID="test-purchases-card">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.testTitle}>{t('testAllToggle')}</Text>
              <Text style={styles.backupHint}>{t('testAllDesc')}</Text>
            </View>
            <Toggle
              value={purchases.testAll === true}
              onValueChange={(v) => {
                setPurchasesReset(false);
                setTestAllPurchases(v);
              }}
              accessibilityLabel={t('testAllToggle')}
              testID="test-all-purchases"
            />
          </View>
          <Text style={styles.purchasesSummary} testID="purchases-summary">
            {t('purchasesSummary', {
              films: purchaseCounts(purchases).films,
              wrapped: purchaseCounts(purchases).wrapped,
            })}
          </Text>
          <Button
            label={t('purchasesReset')}
            icon="refresh-outline"
            variant="secondary"
            small
            disabled={
              purchases.testAll !== true &&
              purchaseCounts(purchases).films === 0 &&
              purchaseCounts(purchases).wrapped === 0
            }
            onPress={() => {
              resetPurchases();
              setPurchasesReset(true);
            }}
            testID="purchases-reset"
            style={{ marginTop: 10, alignSelf: 'flex-start' }}
          />
          {purchasesReset ? (
            <Text style={styles.backupOk} testID="purchases-reset-note">
              {t('purchasesResetDone')}
            </Text>
          ) : null}
        </Card>

        <Card style={styles.demoCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <Ionicons name="information-circle-outline" size={20} color={colors.gold} />
            <Text style={styles.demoTitle}>{t('demoTitle')}</Text>
          </View>
          <Text style={styles.demoBody}>{t('demoBody')}</Text>
          <Button
            label={t('resetDemo')}
            icon="refresh-outline"
            variant="danger"
            small
            onPress={() => setResetOpen(true)}
            style={{ marginTop: 14, alignSelf: 'flex-start' }}
          />
        </Card>

        <Text style={styles.footer}>{t('footer')}</Text>
      </ScrollView>

      <Sheet
        visible={!!pendingBackup && !replaceOpen}
        onClose={() => setPendingBackup(null)}
        title={t('backupPreviewTitle')}
      >
        {pendingBackup ? (
          <>
            <Text style={styles.previewSummary} testID="backup-preview-summary">
              {t('backupPreviewSummary', {
                challenges: pendingBackup.summary.challenges,
                entries: pendingBackup.summary.entries,
              })}
            </Text>
            <Text style={styles.previewDetail} testID="backup-preview-detail">
              {t('backupPreviewDetail', {
                archived: pendingBackup.summary.archived,
                withLives: pendingBackup.summary.withLives,
                lifeLosses: pendingBackup.summary.lifeLosses,
              })}
            </Text>
            <Text style={styles.previewDetail} testID="backup-preview-settings">
              {t('backupPreviewSettings', {
                lang: backupLangLabel(pendingBackup.summary.lang),
                theme: backupThemeLabel(pendingBackup.summary.theme),
                name: pendingBackup.summary.meName,
              })}
            </Text>
            {pendingBackup.summary.clips > 0 ? (
              <Text style={styles.previewDetail} testID="backup-preview-clips">
                {t('backupPreviewClips', { n: pendingBackup.summary.clips })}
              </Text>
            ) : null}
            {pendingBackup.summary.language ? (
              <Text style={styles.previewDetail} testID="backup-preview-language">
                {pendingBackup.summary.language.learned === 1
                  ? t('backupPreviewLanguageOne', {
                      language: languageLabelOf(pendingBackup.summary.language.language),
                    })
                  : t('backupPreviewLanguageMany', {
                      language: languageLabelOf(pendingBackup.summary.language.language),
                      n: pendingBackup.summary.language.learned,
                    })}
              </Text>
            ) : null}
            <Text style={styles.previewDetail} testID="backup-preview-schema">
              {pendingBackup.summary.schemaVersion < BACKUP_VERSION
                ? t('backupPreviewSchemaOlder', {
                    version: pendingBackup.summary.schemaVersion,
                  })
                : t('backupPreviewSchema', {
                    version: pendingBackup.summary.schemaVersion,
                  })}
            </Text>
            <Text style={styles.previewHint}>{t('backupPreviewHint')}</Text>
            <View style={{ gap: 8, marginTop: 16 }}>
              <Button
                label={t('backupMergeCta')}
                icon="git-merge-outline"
                onPress={onMerge}
                testID="backup-merge"
              />
              <Button
                label={t('backupReplaceCta')}
                icon="refresh-outline"
                variant="danger"
                onPress={() => setReplaceOpen(true)}
                testID="backup-replace"
              />
              <Button
                label={t('cancel')}
                variant="secondary"
                onPress={() => setPendingBackup(null)}
                testID="backup-preview-cancel"
              />
            </View>
          </>
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={replaceOpen && !!pendingBackup}
        title={t('backupConfirmTitle')}
        body={
          pendingBackup
            ? t('backupConfirmBody', {
                challenges: pendingBackup.summary.challenges,
                entries: pendingBackup.summary.entries,
              })
            : ''
        }
        confirmLabel={t('backupConfirmCta')}
        destructive
        onClose={() => setReplaceOpen(false)}
        onConfirm={confirmReplace}
      />

      <ConfirmSheet
        visible={resetOpen}
        title={t('resetTitle')}
        body={t('resetBody')}
        confirmLabel={t('resetConfirm')}
        destructive
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemo();
          setResetOpen(false);
        }}
      />

      <Sheet
        visible={langPickerOpen}
        onClose={() => setLangPickerOpen(false)}
        title={t('languageSwitchPick')}
      >
        <View style={{ gap: 8, paddingBottom: 6 }}>
          {SECRET_LANGUAGES.map((item) => {
            const active = language?.language === item.id;
            const name = languageLabelOf(item.id);
            return (
              <Pressable
                key={item.id}
                onPress={() => {
                  if (active) {
                    setLangPickerOpen(false);
                    return;
                  }
                  setLangPickerOpen(false);
                  setSwitchTarget(item.id);
                  setSwitchConfirmOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${item.native}`}
                accessibilityState={{ selected: active }}
                testID={`language-switch-${item.id}`}
                style={({ pressed }) => [
                  styles.langCard,
                  active && { borderColor: colors.custom, backgroundColor: colors.customSoft },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <View style={[styles.langCode, active && { backgroundColor: colors.custom }]}>
                  <Text style={[styles.langCodeText, active && { color: colors.bg }]}>
                    {item.badge}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.langLabel, active && { color: colors.text }]}>{name}</Text>
                  <Text style={styles.languageStatus}>
                    {item.native} · {t('languageDay1Today', { word: item.day1 })}
                  </Text>
                </View>
                {active ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.custom} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      <ConfirmSheet
        visible={switchConfirmOpen && !!switchTarget}
        title={t('languageSwitchTitle')}
        body={
          switchTarget
            ? t('languageSwitchBody', { language: languageLabelOf(switchTarget) })
            : ''
        }
        confirmLabel={t('languageSwitchCta')}
        destructive
        onClose={() => {
          setSwitchConfirmOpen(false);
          setSwitchTarget(null);
        }}
        onConfirm={() => {
          if (switchTarget) switchLanguage(switchTarget);
          setSwitchConfirmOpen(false);
          setSwitchTarget(null);
        }}
      />

      <ConfirmSheet
        visible={languageResetOpen}
        title={t('languageResetTitle')}
        body={t('languageResetBody')}
        confirmLabel={t('languageResetCta')}
        destructive
        onClose={() => setLanguageResetOpen(false)}
        onConfirm={() => {
          resetLanguage();
          setLanguageResetOpen(false);
        }}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  h1: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  saved: {
    color: colors.me,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 10,
  },
  statsCard: {
    marginTop: 12,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
  },
  statsRule: {
    height: 1,
    backgroundColor: colors.border,
    marginHorizontal: 8,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  statValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    maxWidth: '100%',
  },
  statLabel: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 3,
    textAlign: 'center',
  },
  statCaption: {
    color: colors.faint,
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: colors.border,
  },
  languageStatus: {
    color: colors.muted,
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 18,
    marginTop: 2,
  },
  yearCard: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
  yearIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.coralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  yearSub: {
    color: colors.muted,
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 17,
    marginTop: 2,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeCard: {
    flex: 1,
    minHeight: 76,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 10,
  },
  themeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 20,
  },
  themeLabel: {
    color: colors.muted,
    fontSize: 14.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  langCard: {
    width: '100%',
    minHeight: 54,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  langCardActive: {
    borderColor: colors.meBorder,
    backgroundColor: colors.meSoft,
  },
  langCode: {
    width: 32,
    height: 24,
    borderRadius: 7,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langCodeText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  langLabel: {
    flex: 1,
    color: colors.muted,
    fontSize: 14.5,
    fontWeight: '700',
  },
  hint: {
    color: colors.faint,
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 8,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  reminderIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.meSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 15.5,
    fontWeight: '800',
  },
  reminderHint: {
    color: colors.muted,
    fontSize: 13.5,
    lineHeight: 19.5,
    marginTop: 11,
  },
  previewSummary: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.2,
    lineHeight: 28,
  },
  previewDetail: {
    color: colors.muted,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 19,
    marginTop: 8,
  },
  previewHint: {
    color: colors.faint,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 14,
  },
  backupHint: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  testTitle: {
    color: colors.text,
    fontSize: 15.5,
    fontWeight: '800',
    marginBottom: 3,
  },
  purchasesSummary: {
    color: colors.muted,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 19,
    marginTop: 12,
    fontVariant: ['tabular-nums'],
  },
  backupOk: {
    color: colors.ok,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
    marginTop: 10,
  },
  backupErr: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
    marginTop: 10,
  },
  backupErrorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    padding: 11,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  backupErrText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
  demoCard: {
    marginTop: 24,
  },
  demoTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
  },
  demoBody: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
  },
  footer: {
    color: colors.faint,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 26,
  },
});
