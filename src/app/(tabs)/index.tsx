import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChecklistCard } from '@/components/ChecklistCard';
import { DailyClipCard } from '@/components/DailyClipCard';
import { EscalationCard } from '@/components/EscalationCard';
import { LanguageHomeCard } from '@/components/LanguageHomeCard';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { LogSheet } from '@/components/LogSheet';
import { Scoreboard } from '@/components/Scoreboard';
import { TodayCard } from '@/components/TodayCard';
import { WeeklyCard } from '@/components/WeeklyCard';
import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Logo,
  SectionLabel,
  useTypeMeta,
} from '@/components/ui';
import { escalationEnabled } from '@/lib/escalation';
import { loc } from '@/lib/i18n';
import { livesDecided } from '@/lib/lives';
import { countdownOf } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import {
  usesChecklist,
  usesDailyTasks,
  usesPenaltySheet,
  usesValueSheet,
} from '@/lib/tracking';
import type { Side } from '@/lib/types';

export default function HomeScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const typeMeta = useTypeMeta();
  const { challenges, selectedId, setSelected, meName, lang, finishChallenge } =
    useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [logOpen, setLogOpen] = useState(false);
  const [logSide, setLogSide] = useState<Side>('me');
  const [finishOpen, setFinishOpen] = useState(false);

  const active = challenges.filter((c) => c.status === 'active');
  const selected = active.find((c) => c.id === selectedId) ?? active[0];
  const expired = selected ? countdownOf(selected).kind === 'expired' : false;
  const selectedLost = selected ? livesDecided(selected).decided : false;

  const openDetail = (id: string) =>
    router.push({ pathname: '/challenge/[id]', params: { id } });

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 20,
          paddingBottom: 36,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <Logo />
          <Pressable
            onPress={() => router.push('/profile')}
            accessibilityRole="button"
            accessibilityLabel={t('tabProfile')}
            testID="home-profile"
            style={styles.avatarBtn}
          >
            <Avatar name={meName} side="me" size={38} />
          </Pressable>
        </View>

        <Text style={styles.greeting}>{t('homeGreeting', { name: meName })}</Text>
        <Text style={styles.tagline}>{t('homeTagline')}</Text>

        {active.length === 0 || !selected ? (
          <Card style={{ marginTop: 24 }}>
            <EmptyState
              icon="trophy-outline"
              title={t('noActiveDuel')}
              text={t('noActiveDuelText')}
            >
              <Button
                label={t('newChallenge')}
                icon="add"
                onPress={() => router.push('/new')}
              />
            </EmptyState>
          </Card>
        ) : (
          <>
            <SectionLabel style={{ marginTop: 26 }}>{t('activeDuels')}</SectionLabel>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: 10, marginHorizontal: -20 }}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
            >
              {active.map((c) => (
                <Chip
                  key={c.id}
                  label={loc(c.title, lang)}
                  icon={typeMeta[c.type].icon}
                  selected={c.id === selected.id}
                  onPress={() => setSelected(c.id)}
                  style={{ maxWidth: 230 }}
                />
              ))}
            </ScrollView>

            <View style={{ marginTop: 14 }}>
              <Scoreboard challenge={selected} />
            </View>

            {expired ? (
              <Card style={styles.expiredCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons name="alert-circle" size={20} color={colors.danger} />
                  <Text style={styles.expiredTitle}>{t('timeUp')}</Text>
                </View>
                <Text style={styles.expiredText}>{t('timeUpBody')}</Text>
                <Button
                  label={t('finishCta')}
                  icon="flag-outline"
                  onPress={() => setFinishOpen(true)}
                  style={{ marginTop: 14 }}
                />
              </Card>
            ) : selectedLost ? null : (
              <>
                {selected.dailyClip ? (
                  <DailyClipCard key={`clip-${selected.id}`} challenge={selected} side="me" />
                ) : null}
                {escalationEnabled(selected) ? (
                  <EscalationCard
                    key={`esc-${selected.id}`}
                    challenge={selected}
                    side="me"
                    onAdd={(side) => {
                      setLogSide(side);
                      setLogOpen(true);
                    }}
                  />
                ) : usesDailyTasks(selected) ? (
                  <TodayCard key={selected.id} challenge={selected} />
                ) : usesChecklist(selected) ? (
                  <ChecklistCard key={selected.id} challenge={selected} />
                ) : usesValueSheet(selected) || usesPenaltySheet(selected) ? (
                  <Button
                    label={t('addEntry')}
                    icon="add"
                    onPress={() => setLogOpen(true)}
                    style={{ marginTop: 16 }}
                  />
                ) : null}
              </>
            )}

            <Pressable
              onPress={() => openDetail(selected.id)}
              accessibilityRole="button"
              accessibilityLabel={t('detailsLink')}
              testID="open-detail"
              style={({ pressed }) => [styles.detailsLink, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.detailsText}>{t('detailsLink')}</Text>
              <Ionicons name="chevron-forward" size={15} color={colors.muted} />
            </Pressable>
          </>
        )}

        <LanguageHomeCard />

        <WeeklyCard />

        <Pressable
          onPress={() => router.push('/weekly')}
          accessibilityRole="button"
          accessibilityLabel={t('weeklyOpen')}
          testID="open-weekly"
          style={({ pressed }) => [styles.weeklyLink, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.weeklyLinkText}>{t('weeklyOpen')}</Text>
          <Ionicons name="chevron-forward" size={15} color={colors.muted} />
        </Pressable>

        <Pressable
          onPress={() => router.push('/import')}
          accessibilityRole="button"
          accessibilityLabel={`${t('importOpen')}. ${t('importOpenSub')}`}
          testID="open-import-home"
          style={({ pressed }) => [styles.importCard, pressed && { opacity: 0.75 }]}
        >
          <View style={styles.importIcon}>
            <Ionicons name="download-outline" size={19} color={colors.me} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.importTitle}>{t('importOpen')}</Text>
            <Text style={styles.importSub}>{t('importOpenSub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.faint} />
        </Pressable>
      </ScrollView>

      <LogSheet
        challenge={
          selected &&
          !selectedLost &&
          (usesValueSheet(selected) || usesPenaltySheet(selected))
            ? selected
            : null
        }
        visible={logOpen}
        initialSide={logSide}
        onClose={() => setLogOpen(false)}
      />

      <ConfirmSheet
        visible={finishOpen}
        title={t('finishTitle')}
        body={t('finishBody')}
        confirmLabel={t('finishConfirm')}
        onClose={() => setFinishOpen(false)}
        onConfirm={() => {
          if (selected) finishChallenge(selected.id);
          setFinishOpen(false);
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greeting: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.4,
    marginTop: 24,
  },
  tagline: {
    color: colors.muted,
    fontSize: 14.5,
    fontWeight: '500',
    marginTop: 4,
  },
  expiredCard: {
    marginTop: 16,
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
  expiredTitle: {
    color: colors.danger,
    fontSize: 17,
    fontWeight: '900',
  },
  expiredText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  avatarBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -4,
  },
  detailsLink: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
    marginTop: 4,
  },
  detailsText: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '700',
  },
  weeklyLink: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
    marginTop: 4,
  },
  weeklyLinkText: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '700',
  },
  importCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  importIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.meSoft,
    borderWidth: 1,
    borderColor: colors.meBorder,
  },
  importTitle: {
    color: colors.text,
    fontSize: 15.5,
    fontWeight: '800',
  },
  importSub: {
    color: colors.muted,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
    marginTop: 2,
  },
});
