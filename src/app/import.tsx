import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text, TextInput } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Button,
  Card,
  Chip,
  ChoiceRow,
  IconButton,
  SectionLabel,
  useInputStyle,
} from '@/components/ui';
import { pickTextFile } from '@/lib/backup';
import { TKey } from '@/lib/i18n';
import {
  decodeBase64Utf8,
  MAX_IMPORT_DURATION_DAYS,
  missingSideQuestFields,
  parseSideQuestInput,
  parseSideQuestLink,
  parseSideQuestNumber,
  SIDEQUEST_PROOFS,
  SIDEQUEST_TRACKINGS,
  sideQuestChallengeFields,
  SideQuestError,
  SideQuestField,
  SideQuestInput,
  SideQuestTemplate,
} from '@/lib/sidequest';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import {
  ChallengeOrigin,
  DraftTemplateInput,
  ProofLevel,
  SideQuestTracking,
} from '@/lib/types';

type EditorSource = 'json' | 'text' | 'link';

/** Everything the preview editor holds, as strings while the user types. */
interface EditorState {
  source: EditorSource;
  questId?: string;
  questName?: string;
  title: string;
  duration: string;
  tracking?: SideQuestTracking;
  goal: string;
  unit: string;
  tasks: string[];
  proof?: ProofLevel;
}

const TRACKER_KEYS: Record<SideQuestTracking, TKey> = {
  counter: 'trackingSum',
  points: 'importTrackingPoints',
  best: 'trackingBest',
  checklist: 'trackingChecklist',
};

const PROOF_KEYS: Record<ProofLevel, TKey> = {
  none: 'proofNone',
  optional: 'proofOptional',
  required: 'proofRequired',
};

const FIELD_KEYS: Record<SideQuestField, TKey> = {
  title: 'importFieldTitle',
  durationDays: 'importFieldDuration',
  tracking: 'importFieldTracking',
  goal: 'importFieldGoal',
  unit: 'importFieldUnit',
  tasks: 'importFieldTasks',
  proof: 'importFieldProof',
};

const ERROR_KEYS: Record<SideQuestError, TKey> = {
  empty: 'importErrEmpty',
  'invalid-json': 'importErrInvalidJson',
  'not-sidequest': 'importErrNotSideQuest',
  version: 'importErrVersion',
  unrecognized: 'importErrUnrecognized',
  'link-invalid': 'importLinkInvalid',
};

const SOURCE_KEYS: Record<EditorSource, TKey> = {
  json: 'importSourceJson',
  text: 'importSourceText',
  link: 'importSourceLink',
};

function editorFromTemplate(template: SideQuestTemplate, source: EditorSource): EditorState {
  return {
    source,
    questId: template.questId,
    questName: template.questName,
    title: template.title ?? '',
    duration: template.durationDays !== undefined ? String(template.durationDays) : '',
    tracking: template.tracking,
    goal: template.goal !== undefined ? String(template.goal) : '',
    unit: template.unit ?? '',
    tasks: template.tasks.length > 0 ? [...template.tasks] : [],
    proof: template.proof,
  };
}

/**
 * Builds the first state of the screen. A deep link hands over base64 JSON;
 * a broken or foreign link only sets a calm note and leaves the page empty.
 */
function buildInitial(data?: string): {
  input: string;
  editor: EditorState | null;
  linkNote: boolean;
} {
  if (data === undefined) return { input: '', editor: null, linkNote: false };
  const result = parseSideQuestLink(data);
  if (!result.ok) return { input: '', editor: null, linkNote: true };
  const decoded = decodeBase64Utf8(data);
  let input = data;
  if (decoded !== null) {
    try {
      input = JSON.stringify(JSON.parse(decoded), null, 2);
    } catch {
      // parseSideQuestLink already accepted the payload, so this is unreachable.
    }
  }
  return { input, editor: editorFromTemplate(result.template, 'link'), linkNote: false };
}

export default function ImportScreen() {
  const params = useLocalSearchParams<{ data?: string | string[] }>();
  const raw = params.data;
  const data = Array.isArray(raw) ? raw[0] : raw;
  // Keying by the link data resets the editor when a new link arrives.
  return <ImportScreenInner key={data ?? 'empty'} data={data} />;
}

function ImportScreenInner({ data }: { data?: string }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const inputStyle = useInputStyle();
  const { createChallenge, saveDraft } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [init] = useState(() => buildInitial(data));
  const [input, setInput] = useState(init.input);
  const [editor, setEditor] = useState<EditorState | null>(init.editor);
  const [error, setError] = useState<SideQuestError | null>(null);
  const [linkNote, setLinkNote] = useState(init.linkNote);
  const [notice, setNotice] = useState<TKey | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [savedTitle, setSavedTitle] = useState<string | null>(null);

  // Every change re-parses right away: valid input shows the preview, invalid
  // input shows a clear message and never touches saved data.
  const applyInput = (value: string) => {
    setInput(value);
    setLinkNote(false);
    setNotice(null);
    if (!value.trim()) {
      setEditor(null);
      setError(null);
      return;
    }
    const result = parseSideQuestInput(value);
    if (result.ok) {
      setError(null);
      setEditor(editorFromTemplate(result.template, result.template.format));
    } else {
      setError(result.error);
      setEditor(null);
    }
  };

  const updateEditor = (fn: (prev: EditorState) => EditorState) => {
    setEditor((prev) => (prev ? fn(prev) : prev));
  };

  const onPaste = async () => {
    setNotice(null);
    try {
      const clip = await Clipboard.getStringAsync();
      if (!clip || !clip.trim()) {
        setNotice('importPasteEmpty');
        return;
      }
      applyInput(clip);
    } catch {
      setNotice('importPasteFailed');
    }
  };

  const onPickFile = async () => {
    setNotice(null);
    const picked = await pickTextFile();
    if (!picked.ok) {
      if (picked.reason === 'error') setNotice('importPickFailed');
      return;
    }
    setFileName(picked.name);
    if (!picked.text.trim()) {
      applyInput('');
      setNotice('importFileEmpty');
      return;
    }
    applyInput(picked.text);
  };

  const durationNumber =
    editor && /^\d+$/.test(editor.duration.trim()) ? Number(editor.duration.trim()) : undefined;
  const durationDays =
    durationNumber !== undefined &&
    durationNumber >= 1 &&
    durationNumber <= MAX_IMPORT_DURATION_DAYS
      ? durationNumber
      : undefined;
  const usesGoal = !!editor && (!editor.tracking || editor.tracking === 'counter' || editor.tracking === 'best');
  const goalNumber = editor && usesGoal && editor.goal.trim() ? parseSideQuestNumber(editor.goal) : undefined;
  const unitText = editor ? editor.unit.trim() : '';
  const cleanTasks = editor
    ? editor.tasks.map((task) => task.trim()).filter((task) => task.length > 0)
    : [];
  const previewInput: SideQuestInput | null = editor
    ? {
        title: editor.title.trim() || undefined,
        durationDays,
        tracking: editor.tracking,
        goal: usesGoal ? goalNumber : undefined,
        unit: usesGoal ? unitText || undefined : undefined,
        tasks: cleanTasks,
        proof: editor.proof,
      }
    : null;
  const missing = previewInput ? missingSideQuestFields(previewInput) : [];

  const buildDraft = (): DraftTemplateInput | null => {
    if (
      !editor ||
      !previewInput ||
      missing.length > 0 ||
      durationDays === undefined ||
      !editor.tracking ||
      !editor.proof
    ) {
      return null;
    }
    const origin: ChallengeOrigin = { source: 'sidequest' };
    if (editor.questId) origin.questId = editor.questId;
    if (editor.questName) origin.questName = editor.questName;
    const draft: DraftTemplateInput = {
      title: editor.title.trim(),
      durationDays,
      tracking: editor.tracking,
      unit: usesGoal ? unitText : '',
      tasks: cleanTasks,
      proof: editor.proof,
      origin,
    };
    if (usesGoal && goalNumber !== undefined) draft.goal = goalNumber;
    return draft;
  };

  const startChallenge = () => {
    const draft = buildDraft();
    if (!draft) return;
    const mapping = sideQuestChallengeFields({
      tracking: draft.tracking,
      goal: draft.goal,
      unit: draft.unit,
      proof: draft.proof,
    });
    const created = createChallenge({
      type: mapping.type,
      title: draft.title,
      rivalName: t('sidequestRivalDefault'),
      extraRivals: [],
      stake: '',
      durationDays: draft.durationDays,
      tasks: draft.tasks.map((taskTitle) => ({ title: taskTitle })),
      tracking: mapping.tracking,
      proof: mapping.proof,
      unit: mapping.unit,
      target: mapping.target,
      higherWins: mapping.higherWins,
      origin: draft.origin,
    });
    router.replace({ pathname: '/challenge/[id]', params: { id: created.id } });
  };

  const saveAsDraft = () => {
    const draft = buildDraft();
    if (!draft) return;
    saveDraft(draft);
    setSavedTitle(draft.title);
  };

  const resetAll = () => {
    setInput('');
    setEditor(null);
    setError(null);
    setLinkNote(false);
    setNotice(null);
    setFileName(null);
    setSavedTitle(null);
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  // Field label with a "fehlt noch" badge while the value is empty.
  const fieldHead = (label: string, isMissing: boolean, testID: string) => (
    <View style={styles.fieldHead}>
      <Text style={styles.fieldHeadText}>{label}</Text>
      {isMissing ? (
        <View style={styles.missingBadge} testID={testID}>
          <Text style={styles.missingBadgeText}>{t('importMissingBadge')}</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} testID="import-back" />
        <Text style={styles.topTitle}>{t('importSection')}</Text>
        <View style={{ width: 48 }} />
      </View>

      {savedTitle !== null ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Card style={styles.savedCard} testID="import-draft-saved">
            <View style={styles.savedIcon}>
              <Ionicons name="bookmark" size={26} color={colors.me} />
            </View>
            <Text style={styles.savedTitle}>{t('importDraftSavedTitle')}</Text>
            <Text style={styles.savedBody}>{t('importDraftSavedBody', { title: savedTitle })}</Text>
            <Button
              label={t('importDraftOpenNew')}
              icon="add"
              onPress={() => router.replace('/new')}
              testID="import-open-new"
              style={{ marginTop: 18, alignSelf: 'stretch' }}
            />
            <Button
              label={t('importAnother')}
              icon="download-outline"
              variant="secondary"
              onPress={resetAll}
              testID="import-another"
              style={{ marginTop: 8, alignSelf: 'stretch' }}
            />
          </Card>
        </ScrollView>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.h1}>{t('importOpen')}</Text>
            <Text style={styles.sub}>{t('importSub')}</Text>

            <Card style={{ marginTop: 18 }}>
              <View style={styles.fieldHead}>
                <Text style={styles.fieldHeadText}>{t('importInputLabel')}</Text>
              </View>
              <TextInput
                value={input}
                onChangeText={applyInput}
                placeholder={t('importInputPlaceholder')}
                placeholderTextColor={colors.faint}
                selectionColor={colors.me}
                style={[inputStyle, styles.textArea]}
                multiline
                textAlignVertical="top"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={20000}
                accessibilityLabel={t('importInputA11y')}
                testID="import-input"
              />
              <Text style={styles.hint}>{t('importInputHint')}</Text>
              <View style={{ gap: 8, marginTop: 12 }}>
                <Button
                  label={t('importPaste')}
                  icon="clipboard-outline"
                  variant="secondary"
                  small
                  onPress={onPaste}
                  testID="import-paste"
                />
                <Button
                  label={t('importPickFile')}
                  icon="document-attach-outline"
                  variant="secondary"
                  small
                  onPress={onPickFile}
                  testID="import-pick-file"
                />
              </View>
              {fileName ? (
                <Text style={styles.fileNote} testID="import-file-name">
                  {t('importFileLoaded', { name: fileName })}
                </Text>
              ) : null}
              {notice ? (
                <View style={styles.noticeBox} testID="import-notice">
                  <Ionicons name="information-circle-outline" size={17} color={colors.muted} />
                  <Text style={styles.noticeText}>{t(notice)}</Text>
                </View>
              ) : null}
              {error ? (
                <View style={styles.errorBox} testID="import-error">
                  <Ionicons name="alert-circle" size={17} color={colors.danger} />
                  <Text style={styles.errorText}>{t(ERROR_KEYS[error])}</Text>
                </View>
              ) : null}
            </Card>

            {linkNote ? (
              <View style={styles.linkNote} testID="import-link-note">
                <Ionicons name="link-outline" size={17} color={colors.gold} />
                <Text style={styles.linkNoteText}>{t('importLinkInvalid')}</Text>
              </View>
            ) : null}

            {editor ? (
              <Card style={{ marginTop: 16 }} testID="import-preview">
                <View style={styles.previewHead}>
                  <SectionLabel>{t('importPreviewLabel')}</SectionLabel>
                  <View style={styles.sourcePill} testID="import-source">
                    <Ionicons name="download-outline" size={12} color={colors.me} />
                    <Text style={styles.sourcePillText}>{t(SOURCE_KEYS[editor.source])}</Text>
                  </View>
                </View>
                {editor.questName ? (
                  <Text style={styles.questLine} testID="import-quest">
                    {t('importQuestLine', { name: editor.questName })}
                  </Text>
                ) : null}
                {missing.length > 0 ? (
                  <View style={styles.missingBox} testID="import-missing">
                    <Ionicons name="alert-circle-outline" size={16} color={colors.gold} />
                    <Text style={styles.missingBoxText}>
                      {t('importMissingLabel', {
                        fields: missing.map((field) => t(FIELD_KEYS[field])).join(', '),
                      })}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.block}>
                  {fieldHead(t('importFieldTitle'), missing.includes('title'), 'import-missing-title')}
                  <TextInput
                    value={editor.title}
                    onChangeText={(value) => updateEditor((prev) => ({ ...prev, title: value }))}
                    placeholder={t('importTitlePlaceholder')}
                    placeholderTextColor={colors.faint}
                    selectionColor={colors.me}
                    style={inputStyle}
                    maxLength={60}
                    testID="import-title-input"
                  />
                </View>

                <View style={styles.block}>
                  {fieldHead(
                    t('importDurationLabel'),
                    missing.includes('durationDays'),
                    'import-missing-duration',
                  )}
                  <TextInput
                    value={editor.duration}
                    onChangeText={(value) =>
                      updateEditor((prev) => ({
                        ...prev,
                        duration: value.replace(/[^0-9]/g, '').slice(0, 4),
                      }))
                    }
                    placeholder={t('importDurationPlaceholder')}
                    placeholderTextColor={colors.faint}
                    selectionColor={colors.me}
                    keyboardType="number-pad"
                    style={inputStyle}
                    maxLength={4}
                    testID="import-duration-input"
                  />
                </View>

                <View style={styles.block}>
                  {fieldHead(
                    t('importFieldTracking'),
                    missing.includes('tracking'),
                    'import-missing-tracking',
                  )}
                  <View style={styles.chipsRow} accessibilityRole="radiogroup">
                    {SIDEQUEST_TRACKINGS.map((kind) => (
                      <Chip
                        key={kind}
                        label={t(TRACKER_KEYS[kind])}
                        selected={editor.tracking === kind}
                        onPress={() => updateEditor((prev) => ({ ...prev, tracking: kind }))}
                        testID={`import-tracking-${kind}`}
                      />
                    ))}
                  </View>
                </View>

                {usesGoal ? (
                  <View style={[styles.block, styles.twoCols]}>
                    <View style={styles.col}>
                      {fieldHead(t('importFieldGoal'), missing.includes('goal'), 'import-missing-goal')}
                      <TextInput
                        value={editor.goal}
                        onChangeText={(value) =>
                          updateEditor((prev) => ({
                            ...prev,
                            goal: value.replace(/[^0-9.,]/g, '').slice(0, 10),
                          }))
                        }
                        placeholder={t('importGoalPlaceholder')}
                        placeholderTextColor={colors.faint}
                        selectionColor={colors.me}
                        keyboardType="decimal-pad"
                        style={inputStyle}
                        maxLength={10}
                        testID="import-goal-input"
                      />
                    </View>
                    <View style={styles.col}>
                      {fieldHead(t('importFieldUnit'), missing.includes('unit'), 'import-missing-unit')}
                      <TextInput
                        value={editor.unit}
                        onChangeText={(value) => updateEditor((prev) => ({ ...prev, unit: value }))}
                        placeholder={t('importUnitPlaceholder')}
                        placeholderTextColor={colors.faint}
                        selectionColor={colors.me}
                        style={inputStyle}
                        maxLength={16}
                        autoCapitalize="none"
                        autoCorrect={false}
                        testID="import-unit-input"
                      />
                    </View>
                  </View>
                ) : (
                  <View style={styles.goalHint} testID="import-goal-hint">
                    <Ionicons name="information-circle-outline" size={16} color={colors.muted} />
                    <Text style={styles.goalHintText}>
                      {t('importGoalSkipped', {
                        tracker: t(TRACKER_KEYS[editor.tracking ?? 'counter']),
                      })}
                    </Text>
                  </View>
                )}

                <View style={styles.block}>
                  {fieldHead(t('importFieldTasks'), missing.includes('tasks'), 'import-missing-tasks')}
                  {editor.tasks.length > 0 ? (
                    <View style={{ gap: 8 }}>
                      {editor.tasks.map((task, index) => (
                        <View key={index} style={styles.taskRow}>
                          <TextInput
                            value={task}
                            onChangeText={(value) =>
                              updateEditor((prev) => ({
                                ...prev,
                                tasks: prev.tasks.map((item, i) => (i === index ? value : item)),
                              }))
                            }
                            placeholder={t('importTaskPlaceholder')}
                            placeholderTextColor={colors.faint}
                            selectionColor={colors.me}
                            style={[inputStyle, { flex: 1, minHeight: 48 }]}
                            maxLength={80}
                            testID={`import-task-${index}`}
                          />
                          <IconButton
                            icon="close"
                            size={32}
                            onPress={() =>
                              updateEditor((prev) => ({
                                ...prev,
                                tasks: prev.tasks.filter((_, i) => i !== index),
                              }))
                            }
                            color={colors.muted}
                            bg="transparent"
                            borderColor="transparent"
                            accessibilityLabel={t('close')}
                            testID={`import-task-remove-${index}`}
                          />
                        </View>
                      ))}
                    </View>
                  ) : null}
                  <Pressable
                    onPress={() => updateEditor((prev) => ({ ...prev, tasks: [...prev.tasks, ''] }))}
                    accessibilityRole="button"
                    accessibilityLabel={t('importAddTask')}
                    testID="import-add-task"
                    style={({ pressed }) => [styles.addRow, pressed && { opacity: 0.6 }]}
                  >
                    <Ionicons name="add" size={17} color={colors.me} />
                    <Text style={styles.addRowText}>{t('importAddTask')}</Text>
                  </Pressable>
                </View>

                <View style={styles.block}>
                  {fieldHead(t('importFieldProof'), missing.includes('proof'), 'import-missing-proof')}
                  <View accessibilityRole="radiogroup" style={styles.proofList}>
                    {SIDEQUEST_PROOFS.map((level) => (
                      <ChoiceRow
                        key={level}
                        title={t(PROOF_KEYS[level])}
                        selected={editor.proof === level}
                        onPress={() => updateEditor((prev) => ({ ...prev, proof: level }))}
                        testID={`import-proof-${level}`}
                      />
                    ))}
                  </View>
                </View>
              </Card>
            ) : null}
          </ScrollView>

          {editor ? (
            <View
              style={[
                styles.bottomBar,
                { paddingBottom: Math.max(insets.bottom, 12) + 6 },
              ]}
            >
              {missing.length > 0 ? (
                <View style={styles.bottomHintRow} testID="import-actions-hint">
                  <Ionicons name="information-circle-outline" size={15} color={colors.muted} />
                  <Text style={styles.bottomHintText}>
                    {missing.length === 1
                      ? t('importActionsHintOne')
                      : t('importActionsHintMany', { n: missing.length })}
                  </Text>
                </View>
              ) : null}
              <Button
                label={t('importStart')}
                icon="flash"
                onPress={startChallenge}
                disabled={missing.length > 0}
                testID="import-start"
              />
              <Button
                label={t('importSaveDraft')}
                icon="bookmark-outline"
                variant="secondary"
                onPress={saveAsDraft}
                disabled={missing.length > 0}
                testID="import-save-draft"
                style={{ marginTop: 8 }}
              />
            </View>
          ) : null}
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 10,
    },
    topTitle: {
      flex: 1,
      color: colors.text,
      fontSize: 17,
      fontWeight: '800',
      textAlign: 'center',
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 28,
    },
    h1: {
      color: colors.text,
      fontSize: 27,
      fontWeight: '900',
      letterSpacing: -0.4,
      lineHeight: 32,
    },
    sub: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 6,
    },
    textArea: {
      minHeight: 158,
      maxHeight: 230,
      paddingTop: 12,
      fontSize: 15,
      lineHeight: 21,
      fontWeight: '500',
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 10,
    },
    fieldHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 8,
    },
    fieldHeadText: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
    },
    missingBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    missingBadgeText: {
      color: colors.gold,
      fontSize: 10.5,
      fontWeight: '800',
      letterSpacing: 0.3,
    },
    noticeBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 12,
      padding: 10,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    noticeText: {
      flex: 1,
      color: colors.muted,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
    },
    fileNote: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '600',
      marginTop: 10,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 12,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    errorText: {
      flex: 1,
      color: colors.danger,
      fontSize: 13.5,
      fontWeight: '700',
      lineHeight: 19,
    },
    linkNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 14,
      padding: 12,
      borderRadius: radius.lg,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    linkNoteText: {
      flex: 1,
      color: colors.gold,
      fontSize: 13.5,
      fontWeight: '700',
      lineHeight: 19,
    },
    previewHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
    },
    sourcePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.meSoft,
      borderWidth: 1,
      borderColor: colors.meBorder,
    },
    sourcePillText: {
      color: colors.me,
      fontSize: 11.5,
      fontWeight: '800',
    },
    questLine: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
      marginTop: 8,
    },
    missingBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 12,
      padding: 10,
      borderRadius: radius.md,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    missingBoxText: {
      flex: 1,
      color: colors.gold,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
    },
    block: {
      marginTop: 16,
    },
    twoCols: {
      flexDirection: 'row',
      gap: 10,
      alignItems: 'flex-start',
    },
    col: {
      flex: 1,
      minWidth: 0,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    goalHint: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 16,
      padding: 10,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    goalHintText: {
      flex: 1,
      color: colors.muted,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 18,
    },
    taskRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    addRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      minHeight: 48,
      paddingVertical: 10,
      marginTop: 2,
    },
    addRowText: {
      color: colors.me,
      fontSize: 14,
      fontWeight: '800',
    },
    proofList: {
      gap: 4,
    },
    bottomBar: {
      paddingHorizontal: 20,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.bg,
    },
    bottomHintRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginBottom: 10,
    },
    bottomHintText: {
      flex: 1,
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 18,
    },
    savedCard: {
      marginTop: 18,
      alignItems: 'center',
      paddingVertical: 28,
      paddingHorizontal: 20,
    },
    savedIcon: {
      width: 64,
      height: 64,
      borderRadius: 22,
      backgroundColor: colors.meSoft,
      borderWidth: 1,
      borderColor: colors.meBorder,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    savedTitle: {
      color: colors.text,
      fontSize: 21,
      fontWeight: '900',
      textAlign: 'center',
    },
    savedBody: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'center',
      marginTop: 8,
    },
  });
