import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { EscalationPreview } from '@/components/EscalationPreview';
import { FilmPriceNotice } from '@/components/FilmPriceNotice';
import {
  Button,
  Card,
  Chip,
  ChoiceRow,
  FieldLabel,
  IconButton,
  useInputStyle,
  SectionLabel,
  Segmented,
  Toggle,
  TypeBadge,
  useTypeMeta,
} from '@/components/ui';
import {
  DEFAULT_PENALTY_RULES,
  DEFAULT_POINT_TASKS,
  loc,
  TKey,
  UNIT_SUGGESTIONS,
} from '@/lib/i18n';
import { DEFAULT_LIVES, MAX_LIVES, MIN_LIVES } from '@/lib/lives';
import { formatNumber } from '@/lib/scoring';
import { NewChallengeInput, useStore, useT } from '@/lib/store';
import {
  ChallengeTemplate,
  TEMPLATE_CATEGORIES,
  TEMPLATES,
  TemplateCategory,
} from '@/lib/templates';
import { todayKey } from '@/lib/date';
import { clipStartDate, nextJanuaryFirst } from '@/lib/clips';
import { escalationRuleText } from '@/lib/escalation';
import { COURSE_DAYS, courseDay, learnedCount } from '@/lib/language';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { PROOF_LEVELS, TRACKING_KINDS } from '@/lib/tracking';
import {
  ChallengeOrigin,
  ChallengeType,
  DraftTemplate,
  EscalationConfig,
  EscalationKind,
  LocalText,
  ProofLevel,
  TrackingKind,
} from '@/lib/types';

const TYPES: ChallengeType[] = ['points', 'money', 'savings', 'penalty', 'custom'];
const CURRENCIES = ['€', '$', '£'];
const DURATIONS: { days: number; key: TKey }[] = [
  { days: 14, key: 'dur14' },
  { days: 28, key: 'dur28' },
  { days: 30, key: 'dur30' },
  { days: 90, key: 'dur90' },
  { days: 180, key: 'dur180' },
  { days: 365, key: 'dur365' },
];

const TRACKING_TITLE: Record<TrackingKind, TKey> = {
  sum: 'trackingSum',
  best: 'trackingBest',
  checklist: 'trackingChecklist',
};
const TRACKING_DESC: Record<TrackingKind, TKey> = {
  sum: 'trackingSumDesc',
  best: 'trackingBestDesc',
  checklist: 'trackingChecklistDesc',
};
const PROOF_TITLE: Record<ProofLevel, TKey> = {
  none: 'proofNone',
  optional: 'proofOptional',
  required: 'proofRequired',
};
const PROOF_DESC: Record<ProofLevel, TKey> = {
  none: 'proofNoneDesc',
  optional: 'proofOptionalDesc',
  required: 'proofRequiredDesc',
};
const ESC_KINDS: EscalationKind[] = ['fixed', 'step', 'double'];
const ESC_KIND_TITLE: Record<EscalationKind, TKey> = {
  fixed: 'escKindFixed',
  step: 'escKindStep',
  double: 'escKindDouble',
};
const ESC_KIND_DESC: Record<EscalationKind, TKey> = {
  fixed: 'escKindFixedDesc',
  step: 'escKindStepDesc',
  double: 'escKindDoubleDesc',
};
// Sport suggestions of the escalation template: chip label, prefilled sport and matching unit.
const ESC_SPORTS: { key: string; label: LocalText; sport: LocalText; unit: LocalText }[] = [
  {
    key: 'rope',
    label: { de: 'Seilspringen', en: 'Jump rope' },
    sport: { de: 'Seilspringen', en: 'Jump rope' },
    unit: { de: 'Wdh.', en: 'reps' },
  },
  {
    key: 'pushups',
    label: { de: 'Liegestütze', en: 'Push-ups' },
    sport: { de: 'Liegestütze', en: 'Push-ups' },
    unit: { de: 'Wdh.', en: 'reps' },
  },
  {
    key: 'squats',
    label: { de: 'Kniebeugen', en: 'Squats' },
    sport: { de: 'Kniebeugen', en: 'Squats' },
    unit: { de: 'Wdh.', en: 'reps' },
  },
  {
    key: 'run',
    label: { de: 'Laufen in km', en: 'Running in km' },
    sport: { de: 'Laufen', en: 'Running' },
    unit: { de: 'km', en: 'km' },
  },
  {
    key: 'pullups',
    label: { de: 'Klimmzüge', en: 'Pull-ups' },
    sport: { de: 'Klimmzüge', en: 'Pull-ups' },
    unit: { de: 'Wdh.', en: 'reps' },
  },
];
const ESC_UNITS: LocalText[] = [
  { de: 'Wdh.', en: 'reps' },
  { de: 'km', en: 'km' },
  { de: 'Sek.', en: 'sec' },
  { de: 'Min.', en: 'min' },
];

function parseNum(text: string): number {
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

export default function NewChallengeScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const inputStyle = useInputStyle();
  const typeMeta = useTypeMeta();
  const { createChallenge, lang, drafts, deleteDraft, language } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState<'type' | 'details'>('type');
  const [template, setTemplate] = useState<ChallengeTemplate | null>(null);
  const [draft, setDraft] = useState<DraftTemplate | null>(null);
  const [origin, setOrigin] = useState<ChallengeOrigin | undefined>(undefined);
  const [draftToDelete, setDraftToDelete] = useState<DraftTemplate | null>(null);
  const [templateCategory, setTemplateCategory] = useState<'all' | TemplateCategory>('all');
  const [type, setType] = useState<ChallengeType>('points');
  const [tracking, setTracking] = useState<TrackingKind>('sum');
  const [proof, setProof] = useState<ProofLevel>('none');
  const [dailyClip, setDailyClip] = useState(false);
  const [clipCounts, setClipCounts] = useState(false);
  const [startJan1, setStartJan1] = useState(false);
  const [livesOn, setLivesOn] = useState(false);
  const [livesStart, setLivesStart] = useState(DEFAULT_LIVES);
  const [livesTriggers, setLivesTriggers] = useState<string[]>([]);
  const [escSport, setEscSport] = useState('');
  const [escStart, setEscStart] = useState('10');
  const [escKind, setEscKind] = useState<EscalationKind>('step');
  const [escStep, setEscStep] = useState('10');
  const [escCapOn, setEscCapOn] = useState(true);
  const [escCap, setEscCap] = useState('500');
  const [title, setTitle] = useState('');
  const [rival, setRival] = useState('');
  const [extraRivals, setExtraRivals] = useState<string[]>([]);
  const [stake, setStake] = useState('');
  const [duration, setDuration] = useState(365);
  const [tasks, setTasks] = useState<string[]>([]);
  const [taskTargets, setTaskTargets] = useState<string[]>([]);
  const [currency, setCurrency] = useState('€');
  const [unit, setUnit] = useState('');
  const [target, setTarget] = useState('');
  const [higherWins, setHigherWins] = useState(true);
  const [penalty, setPenalty] = useState('5');
  const [error, setError] = useState<TKey | null>(null);
  // The escalation template brings its own form instead of tracker and target.
  const escalationOn = template?.escalation !== undefined;
  const escTitleFor = (sport: string) =>
    sport.trim() ? t('escTitlePattern', { sport: sport.trim() }) : t('escTemplateTitle');

  // Clear a validation message as soon as the user changes any input.
  const edit = (fn: () => void) => {
    setError(null);
    fn();
  };

  const goBack = () => {
    if (step === 'details') {
      setStep('type');
      setError(null);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const chooseType = (tp: ChallengeType) => {
    setTemplate(null);
    setDraft(null);
    setOrigin(undefined);
    setType(tp);
    setTracking('sum');
    setProof('none');
    setDailyClip(false);
    setClipCounts(false);
    setStartJan1(false);
    setLivesOn(false);
    setLivesStart(DEFAULT_LIVES);
    setLivesTriggers([]);
    setTitle(t(typeMeta[tp].sampleKey));
    const nextTasks =
      tp === 'points'
        ? [...DEFAULT_POINT_TASKS[lang]]
        : tp === 'penalty'
          ? [...DEFAULT_PENALTY_RULES[lang]]
          : [];
    setTasks(nextTasks);
    setTaskTargets(nextTasks.map(() => ''));
    setCurrency('€');
    setUnit('');
    setTarget(tp === 'savings' ? '10000' : '');
    setHigherWins(true);
    setPenalty('5');
    setDuration(365);
    setError(null);
    setStep('details');
  };

  // Templates only prefill the form. Every field stays editable afterwards.
  const applyTemplate = (tpl: ChallengeTemplate) => {
    setTemplate(tpl);
    setDraft(null);
    setOrigin(undefined);
    setType(tpl.type);
    setTracking(tpl.tracking);
    setProof(tpl.proof);
    setDailyClip(tpl.dailyClip === true);
    setClipCounts(tpl.clipCounts === true);
    setStartJan1(tpl.startJanuary1 === true);
    if (tpl.lives) {
      setLivesOn(true);
      setLivesStart(tpl.lives.start);
      setLivesTriggers(tpl.lives.triggers.map((trigger) => loc(trigger, lang)));
    } else {
      setLivesOn(false);
      setLivesStart(DEFAULT_LIVES);
      setLivesTriggers([]);
    }
    if (tpl.escalation) {
      const esc = tpl.escalation;
      setEscSport(esc.sport ? loc(esc.sport, lang) : '');
      setEscStart(String(esc.start));
      setEscKind(esc.kind);
      setEscStep(esc.step !== undefined ? String(esc.step) : '10');
      setEscCapOn(esc.cap !== undefined);
      setEscCap(esc.cap !== undefined ? String(esc.cap) : '500');
    }
    setTitle(loc(tpl.title, lang));
    // The film has no real opponent; a visible default keeps it creatable in one tap.
    if (tpl.dailyClip === true || tpl.escalation) {
      setRival((prev) => (prev.trim() ? prev : t('sidequestRivalDefault')));
    }
    setTasks([...tpl.tasks[lang]]);
    setTaskTargets(tpl.tasks[lang].map(() => ''));
    setCurrency(tpl.currency);
    setUnit(loc(tpl.unit, lang));
    setTarget(tpl.target);
    setHigherWins(tpl.higherWins);
    setPenalty('5');
    setDuration(tpl.durationDays);
    setError(null);
    setStep('details');
  };

  // A saved draft fills the form like a template and keeps its SideQuest origin.
  const applyDraft = (item: DraftTemplate) => {
    const challengeType: ChallengeType = item.tracking === 'points' ? 'points' : 'custom';
    const trackingKind: TrackingKind =
      item.tracking === 'checklist' ? 'checklist' : item.tracking === 'best' ? 'best' : 'sum';
    setTemplate(null);
    setDraft(item);
    setOrigin(item.origin);
    setType(challengeType);
    setTracking(trackingKind);
    setProof(item.proof);
    setDailyClip(false);
    setClipCounts(false);
    setStartJan1(false);
    setLivesOn(false);
    setLivesStart(DEFAULT_LIVES);
    setLivesTriggers([]);
    setTitle(item.title);
    setTasks([...item.tasks]);
    setTaskTargets(item.tasks.map(() => ''));
    setCurrency('€');
    setRival(t('sidequestRivalDefault'));
    setExtraRivals([]);
    setStake('');
    setUnit(item.unit);
    setTarget(item.goal !== undefined ? String(item.goal) : '');
    setHigherWins(true);
    setPenalty('5');
    setDuration(item.durationDays);
    setError(null);
    setStep('details');
  };

  // Same calm meta line as the catalog cards, built from a saved draft.
  const draftMeta = (item: DraftTemplate): string => {
    const days = item.durationDays === 1 ? t('tplDayOne') : t('tplDays', { n: item.durationDays });
    const tracker =
      item.tracking === 'checklist'
        ? t('trackingChecklist')
        : item.tracking === 'best'
          ? t('trackingBest')
          : item.tracking === 'points'
            ? t('importTrackingPoints')
            : t('trackingSum');
    let goal: string;
    if (item.tracking === 'points') {
      goal = t('tplGoalPoints');
    } else if (item.tracking === 'checklist') {
      goal = t('tplGoalTasks', { n: item.tasks.length });
    } else {
      const amount = formatNumber(item.goal ?? 0, lang);
      goal = t('tplGoal', { value: item.unit ? `${amount} ${item.unit}` : amount });
    }
    const proof =
      item.proof === 'required'
        ? t('tplProofRequired')
        : item.proof === 'optional'
          ? t('tplProofOptional')
          : t('tplProofNone');
    return `${days} · ${tracker} · ${goal} · ${proof}`;
  };

  // One calm line on every catalog card: duration, tracker, goal and proof.
  const templateMeta = (tpl: ChallengeTemplate): string => {
    const days = tpl.durationDays === 1 ? t('tplDayOne') : t('tplDays', { n: tpl.durationDays });
    const proof =
      tpl.dailyClip === true
        ? t('tplProofClip')
        : tpl.proof === 'required'
          ? t('tplProofRequired')
          : tpl.proof === 'optional'
            ? t('tplProofOptional')
            : t('tplProofNone');
    if (tpl.escalation) {
      const rule = escalationRuleText(tpl.escalation, loc(tpl.unit, lang), t, (n) =>
        formatNumber(n, lang),
      );
      return `${days} · ${rule} · ${proof}`;
    }
    const tracker =
      tpl.tracking === 'checklist'
        ? t('trackingChecklist')
        : tpl.tracking === 'best'
          ? t('trackingBest')
          : t('trackingSum');
    let goal: string;
    if (tpl.type === 'points') {
      goal = t('tplGoalPoints');
    } else if (tpl.tracking === 'checklist') {
      goal = t('tplGoalTasks', { n: tpl.tasks[lang].length });
    } else {
      const unitText = tpl.type === 'custom' ? loc(tpl.unit, lang) : tpl.currency;
      const amount = formatNumber(Number(tpl.target), lang);
      goal = t('tplGoal', { value: unitText ? `${amount} ${unitText}` : amount });
    }
    return `${days} · ${tracker} · ${goal} · ${proof}`;
  };

  const visibleTemplates =
    templateCategory === 'all'
      ? TEMPLATES
      : TEMPLATES.filter((tpl) => tpl.category === templateCategory);

  const pickTracking = (kind: TrackingKind) => {
    edit(() => {
      setTracking(kind);
      if (kind === 'checklist' && tasks.length === 0) {
        setTasks(['']);
        setTaskTargets(['']);
      }
    });
  };

  const setTaskAt = (index: number, value: string) => {
    setError(null);
    setTasks((prev) => prev.map((v, i) => (i === index ? value : v)));
  };
  const setTaskTargetAt = (index: number, value: string) => {
    setError(null);
    setTaskTargets((prev) => prev.map((v, i) => (i === index ? value : v)));
  };
  const removeTaskAt = (index: number) => {
    setError(null);
    setTasks((prev) => prev.filter((_, i) => i !== index));
    setTaskTargets((prev) => prev.filter((_, i) => i !== index));
  };
  const addTask = () => {
    setError(null);
    setTasks((prev) => [...prev, '']);
    setTaskTargets((prev) => [...prev, '']);
  };
  const addExtraRival = () => {
    setError(null);
    setExtraRivals((prev) => (prev.length >= 4 ? prev : [...prev, '']));
  };
  const setExtraRivalAt = (index: number, value: string) => {
    setError(null);
    setExtraRivals((prev) => prev.map((v, i) => (i === index ? value : v)));
  };
  const removeExtraRivalAt = (index: number) => {
    setError(null);
    setExtraRivals((prev) => prev.filter((_, i) => i !== index));
  };
  const setLivesTriggerAt = (index: number, value: string) => {
    setError(null);
    setLivesTriggers((prev) => prev.map((v, i) => (i === index ? value : v)));
  };
  const removeLivesTriggerAt = (index: number) => {
    setError(null);
    setLivesTriggers((prev) => prev.filter((_, i) => i !== index));
  };
  const addLivesTrigger = () => {
    setError(null);
    setLivesTriggers((prev) => [...prev, '']);
  };
  const toggleLives = (next: boolean) => {
    edit(() => {
      setLivesOn(next);
      if (next && livesTriggers.length === 0) setLivesTriggers(['']);
    });
  };
  const playerTotal = 2 + extraRivals.filter((n) => n.trim().length > 0).length;

  const pointPreview = (() => {
    const n = tasks.length;
    if (n === 0) return [] as number[];
    const base = Math.floor(100 / n);
    const rem = 100 - base * n;
    return tasks.map((_, i) => base + (i < rem ? 1 : 0));
  })();

  const stakeSuggestions: { key: TKey; value: string }[] = [
    { key: 'stakeNothing', value: '' },
    { key: 'stakeDinner', value: t('stakeDinner') },
    { key: 'stakeVacation', value: t('stakeVacation') },
    { key: 'stakeVideo', value: t('stakeVideo') },
  ];

  const submit = () => {
    setError(null);
    const cleanTitle = title.trim();
    const cleanRival = rival.trim();
    if (!cleanTitle) {
      setError('errName');
      return;
    }
    if (!cleanRival && !escalationOn) {
      setError('errRival');
      return;
    }
    const cleanTasks = tasks
      .map((taskTitle, i) => ({ title: taskTitle.trim(), targetText: (taskTargets[i] ?? '').trim() }))
      .filter((item) => item.title.length > 0);
    if (tracking === 'checklist') {
      if (cleanTasks.length === 0) {
        setError('errChecklistTasks');
        return;
      }
      for (const item of cleanTasks) {
        if (!item.targetText) continue;
        const n = parseNum(item.targetText);
        if (!Number.isFinite(n) || n <= 0) {
          setError('errTaskTarget');
          return;
        }
      }
    } else if (tracking === 'sum' && type === 'points' && cleanTasks.length === 0) {
      setError('errTask');
      return;
    } else if (tracking === 'sum' && type === 'penalty' && cleanTasks.length === 0) {
      setError('errRule');
      return;
    }

    let lives: NewChallengeInput['lives'];
    if (livesOn) {
      const cleanTriggers = livesTriggers.map((v) => v.trim()).filter((v) => v.length > 0);
      if (cleanTriggers.length === 0) {
        setError('errLivesTriggers');
        return;
      }
      lives = { start: livesStart, triggers: cleanTriggers };
    }

    // Escalation template: growing daily goal, optional rival (empty = solo).
    if (escalationOn) {
      if (!escSport.trim()) {
        setError('errEscSport');
        return;
      }
      const cleanUnit = unit.trim();
      if (!cleanUnit) {
        setError('errUnit');
        return;
      }
      // Below 0.01 the rounded goal would be zero, so every day would count as done.
      const start = parseNum(escStart);
      if (!Number.isFinite(start) || start < 0.01) {
        setError('errEscStart');
        return;
      }
      let step: number | undefined;
      if (escKind === 'step') {
        step = parseNum(escStep);
        if (!Number.isFinite(step) || step < 0.01) {
          setError('errEscStep');
          return;
        }
      }
      let cap: number | undefined;
      if (escCapOn) {
        cap = parseNum(escCap);
        if (!Number.isFinite(cap) || cap < start) {
          setError('errEscCap');
          return;
        }
      }
      const cleanExtras = extraRivals.map((n) => n.trim()).filter((n) => n.length > 0);
      // Extra players need a first rival; otherwise the challenge would silently become solo.
      if (!cleanRival && cleanExtras.length > 0) {
        setError('errRival');
        return;
      }
      const created = createChallenge({
        type: 'custom',
        title: cleanTitle,
        rivalName: cleanRival,
        extraRivals: cleanExtras,
        stake: stake.trim(),
        durationDays: duration,
        tasks: [],
        tracking: 'sum',
        proof,
        unit: cleanUnit,
        higherWins: true,
        escalation: {
          start,
          kind: escKind,
          ...(step !== undefined ? { step } : {}),
          ...(cap !== undefined ? { cap } : {}),
        },
        solo: cleanRival ? undefined : true,
        origin,
      });
      router.replace({ pathname: '/challenge/[id]', params: { id: created.id } });
      return;
    }

    let unitValue = '';
    let targetValue: number | undefined;
    let penaltyValue: number | undefined;
    let higher = true;

    if (tracking === 'checklist') {
      // Checklist scores by ticked tasks; unit, target and penalty do not apply.
      unitValue = '';
      higher = true;
    } else if (tracking === 'best') {
      higher = higherWins;
      if (type === 'custom') {
        const customUnit = unit.trim();
        if (!customUnit) {
          setError('errUnit');
          return;
        }
        unitValue = customUnit;
      } else if (type === 'points') {
        unitValue = '';
      } else {
        unitValue = currency;
      }
      if (target.trim()) {
        const n = parseNum(target);
        if (!Number.isFinite(n) || n <= 0) {
          setError('errTarget');
          return;
        }
        targetValue = n;
      }
    } else {
      unitValue = type === 'points' ? '' : currency;
      if (type === 'custom') {
        const customUnit = unit.trim();
        if (!customUnit) {
          setError('errUnit');
          return;
        }
        unitValue = customUnit;
        if (target.trim()) {
          const n = parseNum(target);
          if (!Number.isFinite(n) || n <= 0) {
            setError('errTarget');
            return;
          }
          targetValue = n;
        }
        higher = higherWins;
      } else if (type === 'savings') {
        const n = parseNum(target);
        if (!Number.isFinite(n) || n <= 0) {
          setError('errTarget');
          return;
        }
        targetValue = n;
      } else if (type === 'penalty') {
        const n = parseNum(penalty);
        if (!Number.isFinite(n) || n <= 0) {
          setError('errPenalty');
          return;
        }
        penaltyValue = n;
        higher = false;
      }
    }

    const cleanExtras = extraRivals.map((n) => n.trim()).filter((n) => n.length > 0);
    const input: NewChallengeInput = {
      type,
      title: cleanTitle,
      rivalName: cleanRival,
      extraRivals: cleanExtras,
      stake: stake.trim(),
      durationDays: duration,
      startDate: clipStartDate(dailyClip, startJan1, todayKey()),
      dailyClip,
      clipCounts: dailyClip && clipCounts,
      tasks: cleanTasks.map((item) => ({
        title: item.title,
        target:
          tracking === 'checklist' && item.targetText ? parseNum(item.targetText) : undefined,
      })),
      tracking,
      proof,
      lives,
      unit: unitValue,
      target: targetValue,
      higherWins: higher,
      penaltyPerMiss: penaltyValue,
      origin,
    };
    const created = createChallenge(input);
    router.replace({ pathname: '/challenge/[id]', params: { id: created.id } });
  };

  const currencySelector = (
    <Segmented
      value={currency}
      options={CURRENCIES.map((c) => ({ value: c, label: c }))}
      onChange={(c) => edit(() => setCurrency(c))}
    />
  );

  // Starter tasks: concrete first steps for money, savings and custom duels.
  const starterTasksField = (
    <View style={{ marginTop: 16 }}>
      <FieldLabel>{t('starterTasksLabel')}</FieldLabel>
      <View style={{ gap: 8, marginTop: 8 }}>
        {tasks.map((task, i) => (
          <View key={i} style={styles.taskRow}>
            <TextInput
              value={task}
              onChangeText={(v) => setTaskAt(i, v)}
              placeholder={t('taskPlaceholderStarter')}
              placeholderTextColor={colors.faint}
              selectionColor={colors.me}
              style={[inputStyle, { flex: 1, minHeight: 46 }]}
              maxLength={40}
              testID={`new-task-${i}`}
            />
            <IconButton
              icon="close"
              size={32}
              onPress={() => removeTaskAt(i)}
              color={colors.muted}
              bg="transparent"
              borderColor="transparent"
              accessibilityLabel={t('close')}
              testID={`new-task-remove-${i}`}
            />
          </View>
        ))}
      </View>
      <Pressable
        onPress={addTask}
        accessibilityRole="button"
        accessibilityLabel={t('addTask')}
        testID="new-add-task"
        style={({ pressed }) => [styles.addRow, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="add" size={17} color={colors.me} />
        <Text style={styles.addRowText}>{t('addTask')}</Text>
      </Pressable>
      <Text style={styles.hint}>{t('starterTasksHint')}</Text>
    </View>
  );

  // Checklist tasks: title plus an optional target value, e.g. pull-ups: 20.
  const checklistFields = (
    <>
      <FieldLabel>{t('checklistTasksLabel')}</FieldLabel>
      <View style={{ gap: 8 }}>
        {tasks.map((task, i) => (
          <View key={i} style={styles.taskRow}>
            <TextInput
              value={task}
              onChangeText={(v) => setTaskAt(i, v)}
              placeholder={t('checklistTaskPlaceholder')}
              placeholderTextColor={colors.faint}
              selectionColor={colors.me}
              style={[inputStyle, { flex: 1, minHeight: 48 }]}
              maxLength={40}
              testID={`checklist-task-${i}`}
            />
            <TextInput
              value={taskTargets[i] ?? ''}
              onChangeText={(v) => setTaskTargetAt(i, v)}
              placeholder={t('taskTargetPlaceholder')}
              placeholderTextColor={colors.faint}
              selectionColor={colors.me}
              keyboardType="decimal-pad"
              accessibilityLabel={t('taskTargetA11y', { n: i + 1 })}
              style={[inputStyle, styles.taskTargetInput]}
              maxLength={6}
              testID={`checklist-task-target-${i}`}
            />
            <IconButton
              icon="close"
              size={32}
              onPress={() => removeTaskAt(i)}
              disabled={tasks.length <= 1}
              color={colors.muted}
              bg="transparent"
              borderColor="transparent"
              accessibilityLabel={t('close')}
              testID={`checklist-task-remove-${i}`}
            />
          </View>
        ))}
      </View>
      <Pressable
        onPress={addTask}
        accessibilityRole="button"
        accessibilityLabel={t('addTask')}
        testID="new-add-task"
        style={({ pressed }) => [styles.addRow, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="add" size={17} color={colors.me} />
        <Text style={styles.addRowText}>{t('addTask')}</Text>
      </Pressable>
      <Text style={styles.hint}>{t('checklistTasksHint')}</Text>
    </>
  );

  // Best entry against a target: unit and target stay usable, optional target.
  const bestFields = (
    <>
      {type === 'custom' ? (
        <View>
          <FieldLabel>{t('unitLabel')}</FieldLabel>
          <TextInput
            value={unit}
            onChangeText={(v) => edit(() => setUnit(v))}
            placeholder={t('unitPlaceholder')}
            placeholderTextColor={colors.faint}
            selectionColor={colors.me}
            style={inputStyle}
            maxLength={16}
            testID="new-unit-input"
          />
          <View style={[styles.chips, { marginTop: 8 }]}>
            {UNIT_SUGGESTIONS[lang].map((s) => (
              <Chip
                key={s}
                label={s}
                selected={unit.trim() === s}
                onPress={() => edit(() => setUnit(unit.trim() === s ? '' : s))}
              />
            ))}
          </View>
        </View>
      ) : type === 'points' ? null : (
        <View>
          <FieldLabel>{t('currencyLabel')}</FieldLabel>
          {currencySelector}
        </View>
      )}
      <View style={{ marginTop: 16 }}>
        <FieldLabel>{t('targetLabelBest')}</FieldLabel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TextInput
            value={target}
            onChangeText={(v) => edit(() => setTarget(v))}
            keyboardType="decimal-pad"
            placeholder={t('targetPlaceholderBest')}
            placeholderTextColor={colors.faint}
            selectionColor={colors.me}
            style={[inputStyle, styles.targetInput]}
            maxLength={10}
            testID="new-target-input"
          />
          <Text style={styles.unitSuffix}>
            {type === 'points'
              ? t('ptsShort')
              : type === 'custom'
                ? unit.trim() || t('unitLabel')
                : currency}
          </Text>
        </View>
        <Text style={styles.hint}>{t('trackingBestDesc')}</Text>
      </View>
      <View style={{ marginTop: 16 }}>
        <FieldLabel>{t('whoWins')}</FieldLabel>
        <Segmented
          value={higherWins ? 'higher' : 'lower'}
          options={[
            { value: 'higher', label: t('higherBetter') },
            { value: 'lower', label: t('lowerBetter') },
          ]}
          onChange={(v) => edit(() => setHigherWins(v === 'higher'))}
        />
      </View>
    </>
  );

  const changeEscSport = (next: string) => {
    edit(() => {
      const prevAuto = escTitleFor(escSport);
      setEscSport(next);
      setTitle((prevTitle) =>
        prevTitle.trim() === '' || prevTitle === prevAuto ? escTitleFor(next) : prevTitle,
      );
    });
  };
  const pickEscSport = (sport: LocalText, unitLabel: LocalText) => {
    edit(() => {
      const prevAuto = escTitleFor(escSport);
      const next = loc(sport, lang);
      setEscSport(next);
      setUnit(loc(unitLabel, lang));
      setTitle((prevTitle) =>
        prevTitle.trim() === '' || prevTitle === prevAuto ? escTitleFor(next) : prevTitle,
      );
    });
  };
  // Preview settings, or null while start, step or cap are not usable yet.
  const escPreviewConfig: EscalationConfig | null = (() => {
    if (!escalationOn) return null;
    const start = parseNum(escStart);
    if (!Number.isFinite(start) || start < 0.01) return null;
    let step: number | undefined;
    if (escKind === 'step') {
      step = parseNum(escStep);
      if (!Number.isFinite(step) || step < 0.01) return null;
    }
    let cap: number | undefined;
    if (escCapOn) {
      cap = parseNum(escCap);
      if (!Number.isFinite(cap) || cap < start) return null;
    }
    return { start, kind: escKind, step, cap };
  })();

  // Fields of the escalation template: sport, unit, start, growth, cap and preview.
  const escalationFields = (
    <>
      <View>
        <FieldLabel>{t('escSportLabel')}</FieldLabel>
        <TextInput
          value={escSport}
          onChangeText={changeEscSport}
          placeholder={t('escSportPlaceholder')}
          placeholderTextColor={colors.faint}
          selectionColor={colors.me}
          style={inputStyle}
          maxLength={30}
          testID="esc-sport-input"
        />
        <View style={[styles.chips, { marginTop: 8 }]}>
          {ESC_SPORTS.map((s) => {
            const sport = loc(s.sport, lang);
            return (
              <Chip
                key={s.key}
                label={loc(s.label, lang)}
                selected={escSport.trim().toLowerCase() === sport.toLowerCase()}
                onPress={() => pickEscSport(s.sport, s.unit)}
                testID={`esc-sport-${s.key}`}
              />
            );
          })}
          <Chip
            label={t('escOwnSport')}
            selected={
              !ESC_SPORTS.some(
                (s) => loc(s.sport, lang).toLowerCase() === escSport.trim().toLowerCase(),
              )
            }
            onPress={() => changeEscSport('')}
            testID="esc-sport-own"
          />
        </View>
      </View>
      <View style={{ marginTop: 16 }}>
        <FieldLabel>{t('unitLabel')}</FieldLabel>
        <TextInput
          value={unit}
          onChangeText={(v) => edit(() => setUnit(v))}
          placeholder={t('unitPlaceholder')}
          placeholderTextColor={colors.faint}
          selectionColor={colors.me}
          style={inputStyle}
          maxLength={16}
          testID="new-unit-input"
        />
        <View style={[styles.chips, { marginTop: 8 }]}>
          {ESC_UNITS.map((u) => {
            const label = loc(u, lang);
            return (
              <Chip
                key={label}
                label={label}
                selected={unit.trim() === label}
                onPress={() => edit(() => setUnit(label))}
                testID={`esc-unit-${label}`}
              />
            );
          })}
        </View>
      </View>
      <View style={{ marginTop: 16 }}>
        <FieldLabel>{t('escStartLabel')}</FieldLabel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
          <TextInput
            value={escStart}
            onChangeText={(v) => edit(() => setEscStart(v))}
            keyboardType="decimal-pad"
            selectionColor={colors.me}
            style={[inputStyle, styles.targetInput]}
            maxLength={8}
            testID="esc-start-input"
          />
          <Text style={styles.unitSuffix}>{unit.trim() || t('unitLabel')}</Text>
        </View>
      </View>
      <View style={{ marginTop: 16 }}>
        <FieldLabel>{t('escKindLabel')}</FieldLabel>
        <View accessibilityRole="radiogroup" style={{ gap: 2 }}>
          {ESC_KINDS.map((kind) => (
            <ChoiceRow
              key={kind}
              title={t(ESC_KIND_TITLE[kind])}
              desc={t(ESC_KIND_DESC[kind])}
              selected={escKind === kind}
              onPress={() => edit(() => setEscKind(kind))}
              testID={`esc-kind-${kind}`}
            />
          ))}
        </View>
        {escKind === 'step' ? (
          <View style={{ marginTop: 10 }}>
            <FieldLabel>{t('escStepLabel')}</FieldLabel>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
              <TextInput
                value={escStep}
                onChangeText={(v) => edit(() => setEscStep(v))}
                keyboardType="decimal-pad"
                selectionColor={colors.me}
                style={[inputStyle, styles.targetInput]}
                maxLength={8}
                testID="esc-step-input"
              />
              <Text style={styles.unitSuffix}>+ {unit.trim() || t('unitLabel')}</Text>
            </View>
          </View>
        ) : null}
      </View>
      <View style={{ marginTop: 16 }}>
        <View style={styles.livesRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.livesTitle}>{t('escCapLabel')}</Text>
            <Text style={styles.livesSub}>{t('escCapDesc')}</Text>
          </View>
          <Toggle
            value={escCapOn}
            onValueChange={(v) =>
              edit(() => {
                setEscCapOn(v);
                if (v && !escCap.trim()) setEscCap('500');
              })
            }
            accessibilityLabel={t('escCapLabel')}
            testID="esc-cap-toggle"
          />
        </View>
        {escCapOn ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
            <TextInput
              value={escCap}
              onChangeText={(v) => edit(() => setEscCap(v))}
              keyboardType="decimal-pad"
              placeholder="500"
              placeholderTextColor={colors.faint}
              selectionColor={colors.me}
              style={[inputStyle, styles.targetInput]}
              maxLength={8}
              testID="esc-cap-input"
            />
            <Text style={styles.unitSuffix}>{unit.trim() || t('unitLabel')}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.sectionRule} />
      {escPreviewConfig ? (
        <EscalationPreview config={escPreviewConfig} days={Math.min(30, duration)} unit={unit.trim()} />
      ) : (
        <Text style={styles.hint} testID="esc-preview-hint">
          {t('escPreviewInvalid')}
        </Text>
      )}
    </>
  );

  const renderSumFields = () => {
    if (type === 'points' || type === 'penalty') {
      return (
        <>
          {type === 'penalty' ? (
            <View style={{ marginBottom: 16 }}>
              <FieldLabel>{t('penaltyAmountLabel')}</FieldLabel>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <TextInput
                  value={penalty}
                  onChangeText={(v) => edit(() => setPenalty(v))}
                  keyboardType="decimal-pad"
                  selectionColor={colors.me}
                  style={[inputStyle, { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '900' }]}
                  maxLength={6}
                />
                <View style={{ flex: 1 }}>{currencySelector}</View>
              </View>
            </View>
          ) : null}

          <FieldLabel>
            {type === 'points' ? t('tasksLabelPoints') : t('rulesLabel')}
          </FieldLabel>
          <View style={{ gap: 8 }}>
            {tasks.map((task, i) => (
              <View key={i} style={styles.taskRow}>
                <TextInput
                  value={task}
                  onChangeText={(v) => setTaskAt(i, v)}
                  placeholder={
                    type === 'points'
                      ? t('taskPlaceholderPoints')
                      : t('taskPlaceholderPenalty')
                  }
                  placeholderTextColor={colors.faint}
                  selectionColor={colors.me}
                  style={[inputStyle, { flex: 1, minHeight: 46 }]}
                  maxLength={40}
                />
                {type === 'points' ? (
                  <View style={styles.ptsBadge}>
                    <Text style={styles.ptsBadgeText}>+{pointPreview[i] ?? 0}</Text>
                  </View>
                ) : null}
                <IconButton
                  icon="close"
                  size={32}
                  onPress={() => removeTaskAt(i)}
                  disabled={tasks.length <= 1}
                  color={colors.muted}
                  bg="transparent"
                  borderColor="transparent"
                  accessibilityLabel={t('close')}
                />
              </View>
            ))}
          </View>
          <Pressable
            onPress={addTask}
            accessibilityRole="button"
            style={({ pressed }) => [styles.addRow, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="add" size={17} color={colors.me} />
            <Text style={styles.addRowText}>
              {type === 'points' ? t('addTask') : t('addRule')}
            </Text>
          </Pressable>
          <Text style={styles.hint}>
            {type === 'points'
              ? t('tasksHintPoints', { max: 100 })
              : t('tasksHintPenalty', {
                  amount: `${penalty.trim() || '0'} ${currency}`,
                })}
          </Text>
        </>
      );
    }

    if (type === 'money' || type === 'savings') {
      return (
        <>
          <FieldLabel>{t('currencyLabel')}</FieldLabel>
          {currencySelector}
          {type === 'savings' ? (
            <View style={{ marginTop: 16 }}>
              <FieldLabel>{t('targetLabelSavings')}</FieldLabel>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TextInput
                  value={target}
                  onChangeText={(v) => edit(() => setTarget(v))}
                  keyboardType="decimal-pad"
                  placeholder={t('targetPlaceholder')}
                  placeholderTextColor={colors.faint}
                  selectionColor={colors.me}
                  style={[inputStyle, styles.targetInput]}
                  maxLength={10}
                  testID="new-target-input"
                />
                <Text style={styles.unitSuffix}>{currency}</Text>
              </View>
            </View>
          ) : null}
          {starterTasksField}
        </>
      );
    }

    return (
      <>
        <View>
          <FieldLabel>{t('unitLabel')}</FieldLabel>
          <TextInput
            value={unit}
            onChangeText={(v) => edit(() => setUnit(v))}
            placeholder={t('unitPlaceholder')}
            placeholderTextColor={colors.faint}
            selectionColor={colors.me}
            style={inputStyle}
            maxLength={16}
            testID="new-unit-input"
          />
          <View style={[styles.chips, { marginTop: 8 }]}>
            {UNIT_SUGGESTIONS[lang].map((s) => (
              <Chip
                key={s}
                label={s}
                selected={unit.trim() === s}
                onPress={() => edit(() => setUnit(unit.trim() === s ? '' : s))}
              />
            ))}
          </View>
        </View>
        <View style={{ marginTop: 16 }}>
          <FieldLabel>{t('targetLabelCustom')}</FieldLabel>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TextInput
              value={target}
              onChangeText={(v) => edit(() => setTarget(v))}
              keyboardType="decimal-pad"
              placeholder={t('targetPlaceholder')}
              placeholderTextColor={colors.faint}
              selectionColor={colors.me}
              style={[inputStyle, styles.targetInput]}
              maxLength={10}
              testID="new-target-input"
            />
            <Text style={styles.unitSuffix}>{unit.trim() || t('unitLabel')}</Text>
          </View>
          <Text style={styles.hint}>{t('targetHintCustom')}</Text>
        </View>
        <View style={{ marginTop: 16 }}>
          <FieldLabel>{t('whoWins')}</FieldLabel>
          <Segmented
            value={higherWins ? 'higher' : 'lower'}
            options={[
              { value: 'higher', label: t('higherBetter') },
              { value: 'lower', label: t('lowerBetter') },
            ]}
            onChange={(v) => edit(() => setHigherWins(v === 'higher'))}
          />
        </View>
        {starterTasksField}
      </>
    );
  };

  const renderFields = () => {
    if (escalationOn) return escalationFields;
    if (tracking === 'checklist') return checklistFields;
    if (tracking === 'best') return bestFields;
    return renderSumFields();
  };

  const secretDay = language
    ? Math.min(COURSE_DAYS, Math.max(1, courseDay(language.startDate, todayKey())))
    : 1;
  const secretLearned = language
    ? learnedCount(language.members.find((member) => member.id === 'me')?.learnedDays ?? [])
    : 0;

  return (
    <>
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} />
        <Text style={styles.topTitle}>
          {t('newTitle')}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {step === 'type' ? (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.h1}>{t('chooseType')}</Text>
          <Text style={styles.sub}>{t('chooseTypeSub')}</Text>

          <SectionLabel style={{ marginTop: 22 }}>{t('languageLabel')}</SectionLabel>
          <Card
            onPress={() => router.push(language ? '/language' : '/language/new')}
            accessibilityLabel={`${t('languageTitle')}. ${t('languageHomeSub')}`}
            testID="new-secret-language"
            style={[styles.typeCard, { marginTop: 10 }]}
          >
            <View style={[styles.typeIcon, { backgroundColor: colors.customSoft }]}>
              <Ionicons name="chatbubbles-outline" size={23} color={colors.custom} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.typeTitle}>
                {language ? language.title : t('languageTitle')}
              </Text>
              <Text style={styles.typeDesc}>
                {language
                  ? t('languageSettingsActive', {
                      language: t(language.language === 'es' ? 'languageNameEs' : 'languageNameEn'),
                      day: secretDay,
                      learned: secretLearned,
                    })
                  : t('languageHomeSub')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </Card>

          <SectionLabel style={{ marginTop: 22 }}>{t('templatesLabel')}</SectionLabel>
          <Text style={[styles.sub, { marginTop: 4 }]}>{t('templatesSub')}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginTop: 12, marginHorizontal: -20 }}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
            testID="template-categories"
          >
            <Chip
              label={t('tplCatAll')}
              selected={templateCategory === 'all'}
              onPress={() => setTemplateCategory('all')}
              testID="tpl-cat-all"
            />
            {TEMPLATE_CATEGORIES.map((cat) => (
              <Chip
                key={cat.id}
                label={t(cat.labelKey)}
                icon={cat.icon}
                selected={templateCategory === cat.id}
                onPress={() => setTemplateCategory(cat.id)}
                testID={`tpl-cat-${cat.id}`}
              />
            ))}
          </ScrollView>
          <View style={{ gap: 10, marginTop: 12 }} testID="template-catalog">
            {visibleTemplates.map((tpl) => {
              const meta = typeMeta[tpl.type];
              return (
                <Card
                  key={tpl.id}
                  onPress={() => applyTemplate(tpl)}
                  accessibilityLabel={`${loc(tpl.name, lang)}. ${loc(tpl.desc, lang)}. ${templateMeta(tpl)}`}
                  testID={`template-${tpl.id}`}
                  style={styles.typeCard}
                >
                  <View style={[styles.typeIcon, { backgroundColor: meta.soft }]}>
                    <Ionicons name={meta.icon} size={23} color={meta.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.typeTitle}>{loc(tpl.name, lang)}</Text>
                    {tpl.subtitle ? (
                      <Text style={styles.tplSub}>{loc(tpl.subtitle, lang)}</Text>
                    ) : null}
                    <Text style={styles.typeDesc}>{loc(tpl.desc, lang)}</Text>
                    <Text style={styles.tplMeta} testID={`template-meta-${tpl.id}`}>
                      {templateMeta(tpl)}
                    </Text>
                    {tpl.dailyClip === true ? (
                      <FilmPriceNotice testID={`film-price-notice-${tpl.id}`} />
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                </Card>
              );
            })}
          </View>

          {drafts.length > 0 ? (
            <>
              <SectionLabel style={{ marginTop: 24 }}>{t('draftsLabel')}</SectionLabel>
              <Text style={[styles.sub, { marginTop: 4 }]}>{t('draftsSub')}</Text>
              <View style={{ gap: 10, marginTop: 12 }} testID="draft-list">
                {drafts.map((item) => (
                  <Card key={item.id} style={styles.typeCard}>
                    <Pressable
                      onPress={() => applyDraft(item)}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.title}. ${draftMeta(item)}`}
                      testID={`draft-${item.id}`}
                      style={({ pressed }) => [styles.draftMain, pressed && { opacity: 0.7 }]}
                    >
                      <View style={[styles.typeIcon, { backgroundColor: colors.meSoft }]}>
                        <Ionicons name="bookmark-outline" size={22} color={colors.me} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.typeTitle}>{item.title}</Text>
                        <Text style={styles.typeDesc}>{draftMeta(item)}</Text>
                        {item.origin ? (
                          <Text style={styles.tplMeta}>{t('sidequestTag')}</Text>
                        ) : null}
                      </View>
                    </Pressable>
                    <IconButton
                      icon="trash-outline"
                      size={36}
                      onPress={() => setDraftToDelete(item)}
                      color={colors.muted}
                      bg="transparent"
                      borderColor="transparent"
                      accessibilityLabel={t('draftDelete')}
                      testID={`draft-delete-${item.id}`}
                    />
                  </Card>
                ))}
              </View>
            </>
          ) : null}

          <SectionLabel style={{ marginTop: 24, marginBottom: 10 }}>
            {t('typesLabel')}
          </SectionLabel>
          <View style={{ gap: 10 }}>
            {TYPES.map((tp) => {
              const meta = typeMeta[tp];
              return (
                <Card
                  key={tp}
                  onPress={() => chooseType(tp)}
                  accessibilityLabel={t(meta.titleKey)}
                  testID={`new-type-${tp}`}
                  style={styles.typeCard}
                >
                  <View
                    style={[
                      styles.typeIcon,
                      { backgroundColor: meta.soft },
                    ]}
                  >
                    <Ionicons name={meta.icon} size={23} color={meta.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.typeTitle}>{t(meta.titleKey)}</Text>
                    <Text style={styles.typeDesc}>{t(meta.descKey)}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                </Card>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.typeHeadRow}>
              <TypeBadge type={type} />
              <Pressable
                onPress={() => {
                  setStep('type');
                  setError(null);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.changeLink, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="swap-horizontal" size={15} color={colors.muted} />
                <Text style={styles.changeLinkText}>{t('changeType')}</Text>
              </Pressable>
            </View>
            <Text style={styles.sub}>{t('detailsSub')}</Text>

            {template || draft ? (
              <View
                style={styles.templateBanner}
                testID={draft ? 'draft-banner' : 'template-banner'}
              >
                <Ionicons
                  name={draft ? 'bookmark-outline' : 'sparkles-outline'}
                  size={15}
                  color={colors.me}
                />
                <Text style={styles.templateBannerText}>
                  {template
                    ? t('tplApplied', { name: loc(template.name, lang) })
                    : t('draftApplied', { name: draft?.title ?? '' })}
                </Text>
              </View>
            ) : null}

            <View style={{ marginTop: 18 }}>
              <FieldLabel>{t('nameLabel')}</FieldLabel>
              <TextInput
                value={title}
                onChangeText={(v) => edit(() => setTitle(v))}
                placeholder={t('namePlaceholder')}
                placeholderTextColor={colors.faint}
                selectionColor={colors.me}
                style={inputStyle}
                maxLength={40}
                testID="new-title-input"
              />
            </View>

            <View style={{ marginTop: 16 }}>
              <FieldLabel>{t('rivalLabel')}</FieldLabel>
              <TextInput
                value={rival}
                onChangeText={(v) => edit(() => setRival(v))}
                placeholder={t('rivalPlaceholder')}
                placeholderTextColor={colors.faint}
                selectionColor={colors.me}
                style={inputStyle}
                maxLength={20}
                autoCapitalize="words"
                testID="new-rival-input"
              />
              {extraRivals.map((name, i) => (
                <View key={i} style={styles.extraRivalRow}>
                  <TextInput
                    value={name}
                    onChangeText={(v) => setExtraRivalAt(i, v)}
                    placeholder={t('extraRivalPlaceholder')}
                    placeholderTextColor={colors.faint}
                    selectionColor={colors.me}
                    style={[inputStyle, { flex: 1, minHeight: 46 }]}
                    maxLength={20}
                    autoCapitalize="words"
                    testID={`new-extra-rival-${i}`}
                  />
                  <IconButton
                    icon="close"
                    size={36}
                    onPress={() => removeExtraRivalAt(i)}
                    color={colors.muted}
                    bg="transparent"
                    borderColor="transparent"
                    accessibilityLabel={t('close')}
                  />
                </View>
              ))}
              {extraRivals.length < 4 ? (
                <Pressable
                  onPress={addExtraRival}
                  accessibilityRole="button"
                  accessibilityLabel={t('addRival')}
                  testID="new-add-rival"
                  style={({ pressed }) => [styles.addRow, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name="person-add-outline" size={16} color={colors.me} />
                  <Text style={styles.addRowText}>{t('addRival')}</Text>
                </Pressable>
              ) : null}
              <Text style={styles.hint}>
                {extraRivals.some((n) => n.trim().length > 0)
                  ? t('groupHintActive', { n: playerTotal })
                  : t('groupHint')}
              </Text>
              {escalationOn ? (
                <Text style={styles.hint} testID="esc-solo-hint">
                  {t('escSoloHint')}
                </Text>
              ) : null}
            </View>

            <View style={{ marginTop: 16 }}>
              <FieldLabel>{t('stakeLabel')}</FieldLabel>
              <TextInput
                value={stake}
                onChangeText={(v) => edit(() => setStake(v))}
                placeholder={t('stakePlaceholder')}
                placeholderTextColor={colors.faint}
                selectionColor={colors.me}
                style={inputStyle}
                maxLength={60}
              />
              <View style={styles.chips}>
                {stakeSuggestions.map((s) => {
                  const selected =
                    s.value === '' ? stake.trim() === '' : stake.trim() === s.value;
                  return (
                    <Chip
                      key={s.key}
                      label={t(s.key)}
                      selected={selected}
                      onPress={() => edit(() => setStake(s.value === '' ? '' : selected ? '' : s.value))}
                    />
                  );
                })}
              </View>
              <Text style={styles.hint}>{t('stakeHint')}</Text>
            </View>

            <View style={{ marginTop: 16 }}>
              <FieldLabel>{t('durationLabel')}</FieldLabel>
              <View style={[styles.chips, { marginTop: 0 }]}>
                {DURATIONS.map((d) => (
                  <Chip
                    key={d.days}
                    label={t(d.key)}
                    selected={duration === d.days}
                    onPress={() => edit(() => setDuration(d.days))}
                    testID={`dur-${d.days}`}
                  />
                ))}
              </View>
            </View>

            <Card style={styles.rulesCard}>
              <SectionLabel style={{ marginBottom: 6 }}>
                {escalationOn ? t('escSection') : t('trackingSection')}
              </SectionLabel>
              {!escalationOn ? (
                <>
                  <View accessibilityRole="radiogroup" style={{ gap: 2 }}>
                    {TRACKING_KINDS.map((kind) => (
                      <ChoiceRow
                        key={kind}
                        title={t(TRACKING_TITLE[kind])}
                        desc={t(TRACKING_DESC[kind])}
                        selected={tracking === kind}
                        onPress={() => pickTracking(kind)}
                        testID={`new-tracking-${kind}`}
                      />
                    ))}
                  </View>
                  <View style={styles.sectionRule} />
                </>
              ) : null}
              {renderFields()}
            </Card>

            <Card style={styles.rulesCard} testID="new-proof-card">
              <SectionLabel style={{ marginBottom: 6 }}>{t('proofSection')}</SectionLabel>
              <View accessibilityRole="radiogroup" style={{ gap: 2 }}>
                {PROOF_LEVELS.map((level) => (
                  <ChoiceRow
                    key={level}
                    title={t(PROOF_TITLE[level])}
                    desc={t(PROOF_DESC[level])}
                    selected={proof === level}
                    onPress={() => edit(() => setProof(level))}
                    testID={`new-proof-${level}`}
                  />
                ))}
              </View>
              {proof !== 'none' && type === 'points' && tracking === 'sum' ? (
                <Text style={styles.hint}>{t('proofDailyHint')}</Text>
              ) : null}
              {proof !== 'none' && tracking === 'checklist' ? (
                <Text style={styles.hint}>{t('proofChecklistHint')}</Text>
              ) : null}
              {!escalationOn ? (
                <>
              <View style={styles.sectionRule} />
              <View style={styles.livesRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.livesTitle}>{t('dailyClipToggle')}</Text>
                  <Text style={styles.livesSub}>
                    {clipCounts ? t('dailyClipCountsDesc') : t('dailyClipDesc')}
                  </Text>
                </View>
                <Toggle
                  value={dailyClip}
                  onValueChange={(v) =>
                    edit(() => {
                      setDailyClip(v);
                      if (!v) setClipCounts(false);
                    })
                  }
                  accessibilityLabel={t('dailyClipToggle')}
                  testID="new-daily-clip"
                />
              </View>
              {dailyClip ? (
                <View style={{ marginTop: 14 }}>
                  <FieldLabel>{t('dailyClipStartLabel')}</FieldLabel>
                  <View style={[styles.chips, { marginTop: 6 }]}>
                    <Chip
                      label={t('dailyClipStartJan1')}
                      selected={startJan1}
                      onPress={() => edit(() => setStartJan1(true))}
                      testID="start-jan1"
                    />
                    <Chip
                      label={t('dailyClipStartToday')}
                      selected={!startJan1}
                      onPress={() => edit(() => setStartJan1(false))}
                      testID="start-today"
                    />
                  </View>
                  <Text style={styles.hint} testID="daily-clip-start-hint">
                    {startJan1
                      ? t('dailyClipStartJan1Hint', {
                          date: nextJanuaryFirst(todayKey()).slice(0, 4),
                        })
                      : t('dailyClipStartTodayHint')}
                  </Text>
                </View>
              ) : null}
              {dailyClip ? <FilmPriceNotice testID="new-film-price-notice" /> : null}
                </>
              ) : null}
            </Card>

            {!escalationOn ? (
            <Card style={styles.rulesCard} testID="new-lives-card">
              <SectionLabel>{t('livesSection')}</SectionLabel>
              <View style={styles.livesRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.livesTitle}>{t('livesToggle')}</Text>
                  <Text style={styles.livesSub}>{t('livesDesc')}</Text>
                </View>
                <Toggle
                  value={livesOn}
                  onValueChange={toggleLives}
                  accessibilityLabel={t('livesToggle')}
                  testID="new-lives-toggle"
                />
              </View>
              {livesOn ? (
                <>
                  <View style={styles.sectionRule} />
                  <FieldLabel>{t('livesStartLabel')}</FieldLabel>
                  <View style={styles.livesChips}>
                    {Array.from(
                      { length: MAX_LIVES - MIN_LIVES + 1 },
                      (_, i) => MIN_LIVES + i,
                    ).map((n) => (
                      <Chip
                        key={n}
                        label={String(n)}
                        accessibilityLabel={t('livesStartA11y', { n })}
                        selected={livesStart === n}
                        onPress={() => edit(() => setLivesStart(n))}
                        style={styles.livesChip}
                        testID={`lives-start-${n}`}
                      />
                    ))}
                  </View>
                  <View style={{ marginTop: 16 }}>
                    <FieldLabel>{t('livesTriggersLabel')}</FieldLabel>
                    <View style={{ gap: 8 }}>
                      {livesTriggers.map((trigger, i) => (
                        <View key={i} style={styles.taskRow}>
                          <TextInput
                            value={trigger}
                            onChangeText={(v) => setLivesTriggerAt(i, v)}
                            placeholder={t('livesTriggerPlaceholder')}
                            placeholderTextColor={colors.faint}
                            selectionColor={colors.me}
                            style={[inputStyle, { flex: 1, minHeight: 48 }]}
                            maxLength={40}
                            testID={`lives-trigger-${i}`}
                          />
                          <IconButton
                            icon="close"
                            size={32}
                            onPress={() => removeLivesTriggerAt(i)}
                            disabled={livesTriggers.length <= 1}
                            color={colors.muted}
                            bg="transparent"
                            borderColor="transparent"
                            accessibilityLabel={t('close')}
                            testID={`lives-trigger-remove-${i}`}
                          />
                        </View>
                      ))}
                    </View>
                    <Pressable
                      onPress={addLivesTrigger}
                      accessibilityRole="button"
                      accessibilityLabel={t('addTrigger')}
                      testID="new-add-trigger"
                      style={({ pressed }) => [styles.addRow, pressed && { opacity: 0.6 }]}
                    >
                      <Ionicons name="add" size={17} color={colors.me} />
                      <Text style={styles.addRowText}>{t('addTrigger')}</Text>
                    </Pressable>
                    <Text style={styles.hint}>{t('livesTriggersHint')}</Text>
                  </View>
                </>
              ) : null}
            </Card>
            ) : null}
          </ScrollView>

          <View
            style={[
              styles.bottomBar,
              { paddingBottom: Math.max(insets.bottom, 12) + 6 },
            ]}
          >
            {error ? (
              <View style={[styles.errorBox, { marginTop: 0, marginBottom: 10 }]}>
                <Ionicons name="alert-circle" size={17} color={colors.danger} />
                <Text style={styles.errorText}>{t(error)}</Text>
              </View>
            ) : null}
            <Button label={t('startCta')} icon="flash" onPress={submit} testID="new-submit" />
          </View>
        </>
      )}
    </KeyboardAvoidingView>
    <ConfirmSheet
      visible={!!draftToDelete}
      title={t('draftDeleteTitle')}
      body={draftToDelete ? t('draftDeleteBody', { name: draftToDelete.title }) : ''}
      confirmLabel={t('draftDeleteConfirm')}
      destructive
      onClose={() => setDraftToDelete(null)}
      onConfirm={() => {
        if (draftToDelete) deleteDraft(draftToDelete.id);
        setDraftToDelete(null);
      }}
    />
    </>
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
    gap: 12,
    paddingHorizontal: 20,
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
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14,
    borderRadius: 20,
  },
  draftMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  typeIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeTitle: {
    color: colors.text,
    fontSize: 16.5,
    fontWeight: '800',
  },
  typeDesc: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  tplSub: {
    color: colors.muted,
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 2,
  },
  tplMeta: {
    color: colors.faint,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
    marginTop: 5,
  },
  typeHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  templateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.meSoft,
    borderWidth: 1,
    borderColor: colors.meBorder,
  },
  templateBannerText: {
    flex: 1,
    color: colors.me,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  changeLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
  },
  changeLinkText: {
    color: colors.muted,
    fontSize: 13.5,
    fontWeight: '700',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  hint: {
    color: colors.faint,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
    marginTop: 10,
  },
  rulesCard: {
    marginTop: 20,
    padding: 16,
  },
  livesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  livesTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  livesSub: {
    color: colors.muted,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
    marginTop: 3,
  },
  livesChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  livesChip: {
    minWidth: 48,
  },
  sectionRule: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  taskTargetInput: {
    width: 84,
    flexGrow: 0,
    flexShrink: 0,
    paddingHorizontal: 6,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    minHeight: 48,
  },
  extraRivalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  ptsBadge: {
    minWidth: 42,
    paddingHorizontal: 7,
    height: 28,
    borderRadius: 9,
    backgroundColor: colors.meSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ptsBadgeText: {
    color: colors.me,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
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
  targetInput: {
    flex: 1,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  unitSuffix: {
    color: colors.muted,
    fontSize: 16,
    fontWeight: '800',
    minWidth: 32,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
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
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
});
