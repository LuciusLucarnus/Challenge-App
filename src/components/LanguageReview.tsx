import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Card, Sheet } from '@/components/ui';
import {
  buildQuiz,
  meaningIn,
  QUIZ_SIZE,
  REVIEW_MIN_WORDS,
  wordForDay,
  type QuizQuestion,
} from '@/lib/language';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import type { LanguageCourse } from '@/lib/types';

/**
 * Review card and quiz sheet. Each question shows a learned word and four
 * meanings. Wrong answers come back at the end of the round and lead the
 * next round (saved as review backlog in the course).
 */
export function LanguageReview({ course }: { course: LanguageCourse }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { lang, markLanguageReview } = useStore();

  const [open, setOpen] = useState(false);
  const [queue, setQueue] = useState<QuizQuestion[]>([]);
  const [pos, setPos] = useState(0);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [finished, setFinished] = useState(false);

  const me = course.members.find((member) => member.id === 'me');
  const learnedDays = me?.learnedDays ?? [];
  // Only days with a word in the list can be asked in the quiz.
  const canReview =
    learnedDays.filter((day) => !!wordForDay(course.language, day)).length >= REVIEW_MIN_WORDS;
  const backlog = course.reviewBacklog?.length ?? 0;

  const start = () => {
    const questions = buildQuiz(course.language, learnedDays, course.reviewBacklog ?? [], QUIZ_SIZE);
    if (questions.length === 0) return;
    setQueue(questions);
    setTotal(questions.length);
    setPos(0);
    setSelected(null);
    setMistakes(0);
    setFinished(false);
    setOpen(true);
  };

  const current = finished ? undefined : queue[pos];
  const word = current ? wordForDay(course.language, current.day) : undefined;

  const choose = (optionDay: number) => {
    if (selected !== null || !current) return;
    const correct = optionDay === current.day;
    setSelected(optionDay);
    markLanguageReview(current.day, correct);
    if (!correct) {
      setMistakes((n) => n + 1);
      // Wrong words come back once the rest of the round is done.
      setQueue((q) => [...q, current]);
    }
  };

  const next = () => {
    if (selected === null) return;
    if (pos + 1 >= queue.length) {
      setFinished(true);
      return;
    }
    setPos((n) => n + 1);
    setSelected(null);
  };

  const meaningOf = (day: number) => {
    const entry = wordForDay(course.language, day);
    if (!entry) return '';
    return meaningIn(entry, course.language, lang);
  };

  const correctMeaning = current ? meaningOf(current.day) : '';
  const wasCorrect = current && selected === current.day;

  return (
    <Card style={{ marginTop: 14 }} testID="language-review-card">
      <View style={styles.titleRow}>
        <View style={styles.iconTile}>
          <Ionicons name="repeat-outline" size={18} color={colors.custom} />
        </View>
        <Text style={styles.title}>{t('languageReviewTitle')}</Text>
      </View>
      <Text style={styles.body}>{t('languageReviewBody')}</Text>
      {backlog > 0 ? (
        <Text style={styles.backlog} testID="language-review-backlog">
          {backlog === 1
            ? t('languageReviewBacklogOne')
            : t('languageReviewBacklogMany', { n: backlog })}
        </Text>
      ) : null}
      <Button
        label={t('languageReviewCta')}
        icon="play-outline"
        variant="secondary"
        disabled={!canReview}
        onPress={start}
        testID="language-review-cta"
        style={{ marginTop: 14 }}
      />
      {!canReview ? (
        <Text style={styles.hint} testID="language-review-need">
          {t('languageReviewNeed')}
        </Text>
      ) : null}

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('languageQuizTitle')}
      >
        {finished ? (
          <View testID="language-quiz-done">
            <View style={styles.doneIcon}>
              <Ionicons name="checkmark-circle" size={34} color={colors.ok} />
            </View>
            <Text style={styles.doneTitle}>{t('languageQuizDoneTitle')}</Text>
            <Text style={styles.doneLine} testID="language-quiz-done-words">
              {t('languageQuizDoneWords', { n: total })}
            </Text>
            <Text style={styles.doneLine} testID="language-quiz-done-mistakes">
              {t('languageQuizDoneMistakes', { n: mistakes })}
            </Text>
            <View style={{ gap: 8, marginTop: 18 }}>
              <Button
                label={t('languageQuizAgain')}
                icon="repeat-outline"
                onPress={start}
                testID="language-quiz-again"
              />
              <Button
                label={t('languageQuizClose')}
                variant="secondary"
                onPress={() => setOpen(false)}
                testID="language-quiz-close"
              />
            </View>
          </View>
        ) : current && word ? (
          <View testID="language-quiz">
            <Text style={styles.quizProgress} testID="language-quiz-progress">
              {t('languageQuizProgress', { n: pos + 1, total: queue.length })}
            </Text>
            <Text style={styles.quizPrompt} testID="language-quiz-prompt">
              {t('languageQuizPrompt', { word: word.word })}
            </Text>
            <Text style={styles.quizWord} testID="language-quiz-word" maxScale={1.25}>
              {word.word}
            </Text>
            <Text style={styles.quizPron}>{word.pron}</Text>

            <View style={{ gap: 8, marginTop: 16 }}>
              {current.options.map((optionDay, index) => {
                const picked = selected === optionDay;
                const isAnswer = optionDay === current.day;
                const revealed = selected !== null;
                const tone = !revealed
                  ? null
                  : isAnswer
                    ? { backgroundColor: colors.okSoft, borderColor: colors.ok }
                    : picked
                      ? { backgroundColor: colors.dangerSoft, borderColor: colors.danger }
                      : { opacity: 0.5 };
                return (
                  <Pressable
                    key={optionDay}
                    onPress={() => choose(optionDay)}
                    disabled={revealed}
                    accessibilityRole="button"
                    accessibilityLabel={meaningOf(optionDay)}
                    accessibilityState={{ disabled: revealed }}
                    testID={`language-quiz-option-${index}`}
                    style={({ pressed }) => [
                      styles.option,
                      tone,
                      pressed && !revealed && { opacity: 0.75 },
                    ]}
                  >
                    <Text style={styles.optionText}>{meaningOf(optionDay)}</Text>
                    {revealed && isAnswer ? (
                      <Ionicons name="checkmark-circle" size={20} color={colors.ok} />
                    ) : null}
                    {revealed && picked && !isAnswer ? (
                      <Ionicons name="close-circle" size={20} color={colors.danger} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            {selected !== null ? (
              <View
                style={[
                  styles.feedback,
                  wasCorrect
                    ? { backgroundColor: colors.okSoft, borderColor: colors.okBorder }
                    : { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
                ]}
                testID="language-quiz-feedback"
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
              >
                <Text
                  style={[styles.feedbackTitle, { color: wasCorrect ? colors.ok : colors.danger }]}
                >
                  {wasCorrect
                    ? t('languageQuizCorrect')
                    : t('languageQuizWrong', { meaning: correctMeaning })}
                </Text>
                {!wasCorrect ? (
                  <Text style={styles.feedbackBody}>{t('languageQuizWrongBack')}</Text>
                ) : null}
              </View>
            ) : null}

            {selected !== null ? (
              <Button
                label={t('languageQuizNext')}
                icon="arrow-forward"
                onPress={next}
                testID="language-quiz-next"
                style={{ marginTop: 12 }}
              />
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconTile: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.customSoft,
      borderWidth: 1,
      borderColor: colors.border,
    },
    title: {
      flex: 1,
      color: colors.text,
      fontSize: 17,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    body: {
      color: colors.muted,
      fontSize: 13.5,
      lineHeight: 20,
      fontWeight: '500',
      marginTop: 10,
    },
    backlog: {
      color: colors.custom,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 19,
      marginTop: 8,
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '600',
      marginTop: 8,
    },
    quizProgress: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.7,
      textTransform: 'uppercase',
    },
    quizPrompt: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '700',
      lineHeight: 23,
      marginTop: 10,
    },
    quizWord: {
      color: colors.text,
      fontSize: 34,
      fontWeight: '900',
      letterSpacing: -0.8,
      lineHeight: 42,
      marginTop: 2,
    },
    quizPron: {
      color: colors.custom,
      fontSize: 14.5,
      fontWeight: '700',
      marginTop: 2,
    },
    option: {
      minHeight: 52,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    optionText: {
      flex: 1,
      color: colors.text,
      fontSize: 16,
      fontWeight: '700',
      lineHeight: 22,
    },
    feedback: {
      marginTop: 14,
      borderRadius: radius.lg,
      borderWidth: 1,
      padding: 12,
    },
    feedbackTitle: {
      fontSize: 14.5,
      fontWeight: '800',
      lineHeight: 21,
    },
    feedbackBody: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '600',
      lineHeight: 19,
      marginTop: 4,
    },
    doneIcon: {
      alignItems: 'center',
    },
    doneTitle: {
      color: colors.text,
      fontSize: 20,
      fontWeight: '900',
      textAlign: 'center',
      marginTop: 8,
    },
    doneLine: {
      color: colors.muted,
      fontSize: 14.5,
      fontWeight: '700',
      textAlign: 'center',
      marginTop: 6,
    },
  });
