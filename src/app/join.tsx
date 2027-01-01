import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Avatar,
  Button,
  Card,
  Chip,
  FieldLabel,
  IconButton,
  useInputStyle,
  SectionLabel,
  TypeBadge,
} from '@/components/ui';
import { normalizeCode } from '@/lib/code';
import { loc } from '@/lib/i18n';
import { isGroupChallenge, ME, playerName } from '@/lib/players';
import { computeStanding, formatAmount } from '@/lib/scoring';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge, Side } from '@/lib/types';

/**
 * "Join" in the local prototype: a code finds a duel on this device. Taking
 * over a seat swaps the local player with that participant (entries and
 * confirmations move with the seat). Nothing is sent to a server.
 */
export default function JoinScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const inputStyle = useInputStyle();
  const { challenges, lang, meName, joinChallenge, setSelected } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [input, setInput] = useState('');
  const [checked, setChecked] = useState<string | null>(null);
  const [seat, setSeat] = useState<Side | null>(null);

  const active = challenges.filter((c) => c.status === 'active');
  const found: Challenge | undefined =
    checked && checked.length === 6
      ? challenges.find((c) => c.code === checked)
      : undefined;
  const tooShort = checked !== null && checked.length < 6;
  const notFound = checked !== null && checked.length === 6 && !found;
  const joinable = found && found.status === 'active' ? found : undefined;
  const standing = joinable ? computeStanding(joinable) : null;

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/challenges');
  };

  const onChangeCode = (raw: string) => {
    setInput(raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
    setChecked(null);
    setSeat(null);
  };

  const check = () => {
    setChecked(normalizeCode(input));
    setSeat(null);
  };

  const pickDemo = (c: Challenge) => {
    setInput(c.code);
    setChecked(c.code);
    setSeat(null);
  };

  const confirm = () => {
    if (!joinable || !seat) return;
    joinChallenge(joinable.id, seat);
    setSelected(joinable.id);
    router.replace({ pathname: '/challenge/[id]', params: { id: joinable.id } });
  };

  const seatTone = (selected: boolean) => ({
    backgroundColor: selected ? colors.meSoft : colors.surface2,
    borderColor: selected ? colors.meBorder : colors.border,
  });

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} />
        <Text style={styles.topTitle}>
          {t('joinTitle')}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.h1}>{t('joinTitle')}</Text>
        <Text style={styles.sub}>{t('joinSub')}</Text>

        <View style={styles.demoBox}>
          <Ionicons name="information-circle-outline" size={19} color={colors.gold} />
          <View style={{ flex: 1 }}>
            <Text style={styles.demoTitle}>{t('joinDemoTitle')}</Text>
            <Text style={styles.demoBody}>{t('joinDemoBody')}</Text>
          </View>
        </View>

        <View style={{ marginTop: 20 }}>
          <FieldLabel>{t('inviteLabel')}</FieldLabel>
          <TextInput
            value={input}
            onChangeText={onChangeCode}
            placeholder={t('joinCodePlaceholder')}
            placeholderTextColor={colors.faint}
            selectionColor={colors.me}
            style={[inputStyle, styles.codeInput]}
            maxLength={6}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            returnKeyType="done"
            onSubmitEditing={check}
            testID="join-code"
          />
          <Button
            label={t('joinCheckCta')}
            icon="search-outline"
            variant="secondary"
            onPress={check}
            testID="join-check"
            style={{ marginTop: 10 }}
          />
        </View>

        {tooShort ? (
          <View style={styles.errorBox} testID="join-error">
            <Ionicons name="alert-circle" size={17} color={colors.danger} />
            <Text style={styles.errorText}>{t('joinErrShort')}</Text>
          </View>
        ) : null}

        {notFound ? (
          <View style={styles.errorBox} testID="join-error">
            <Ionicons name="alert-circle" size={17} color={colors.danger} />
            <Text style={styles.errorText}>{t('joinNotFound', { code: checked ?? '' })}</Text>
          </View>
        ) : null}

        {found && found.status === 'finished' ? (
          <View style={[styles.errorBox, styles.warnBox]} testID="join-finished">
            <Ionicons name="time-outline" size={17} color={colors.gold} />
            <Text style={[styles.errorText, { color: colors.gold }]}>{t('joinFinished')}</Text>
          </View>
        ) : null}

        {joinable && standing ? (
          <Card style={{ marginTop: 16 }} testID="join-preview">
            <View style={styles.badgeRow}>
              <TypeBadge type={joinable.type} />
              {isGroupChallenge(joinable) ? (
                <View style={styles.groupPill}>
                  <Ionicons name="people" size={12} color={colors.muted} />
                  <Text style={styles.groupPillText}>
                    {t('groupBadge', { n: standing.ranking.length })}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.matchTitle}>{loc(joinable.title, lang)}</Text>
            <Text style={styles.matchSub}>
              {t('stake')}: {loc(joinable.stake, lang) || t('noStake')}
            </Text>

            <SectionLabel style={{ marginTop: 18, marginBottom: 10 }}>
              {t('joinSeatHint')}
            </SectionLabel>
            <View style={{ gap: 8 }}>
              {standing.ranking.map((row) => {
                const isMe = row.id === ME;
                const selected = seat === row.id;
                const name = isMe
                  ? `${t('you')} (${meName})`
                  : playerName(joinable, row.id, meName);
                return (
                  <Pressable
                    key={row.id}
                    disabled={isMe}
                    onPress={() => setSeat(row.id)}
                    accessibilityRole="radio"
                    aria-pressed={selected}
                    accessibilityState={{ selected, disabled: isMe }}
                    accessibilityLabel={name}
                    testID={`join-seat-${row.id}`}
                    style={({ pressed }) => [
                      styles.seatRow,
                      seatTone(selected),
                      isMe && { opacity: 0.65 },
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <Text style={[styles.seatRank, selected && { color: colors.me }]}>
                      {row.rank}
                    </Text>
                    <Avatar name={isMe ? meName : name} side={row.id} size={32} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.seatName}>
                        {name}
                      </Text>
                      <Text style={styles.seatValue}>
                        {formatAmount(joinable, row.value, lang)}
                      </Text>
                    </View>
                    {isMe ? (
                      <Text style={styles.yourSeat}>{t('joinYourSeat')}</Text>
                    ) : (
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={21}
                        color={selected ? colors.me : colors.faint}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>

            {seat ? (
              <View style={styles.swapBox}>
                <Ionicons name="swap-horizontal" size={16} color={colors.me} />
                <Text style={styles.swapText}>
                  {t('joinSwapHint', { name: playerName(joinable, seat, meName) })}
                </Text>
              </View>
            ) : null}

            <Button
              label={t('joinConfirm')}
              icon="log-in-outline"
              disabled={!seat}
              onPress={confirm}
              testID="join-confirm"
              style={{ marginTop: 14 }}
            />
          </Card>
        ) : null}

        {active.length > 0 ? (
          <View style={{ marginTop: 22 }}>
            <SectionLabel>{t('joinDemoCodes')}</SectionLabel>
            <View style={styles.codeChips}>
              {active.map((c) => (
                <Chip
                  key={c.id}
                  label={`${c.code} · ${loc(c.title, lang)}`}
                  selected={checked === c.code && !!joinable}
                  onPress={() => pickDemo(c)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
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
    paddingBottom: 40,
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
  demoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginTop: 16,
    padding: 13,
    borderRadius: radius.md,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldBorder,
  },
  demoTitle: {
    color: colors.gold,
    fontSize: 13.5,
    fontWeight: '800',
  },
  demoBody: {
    color: colors.muted,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 3,
  },
  codeInput: {
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 5,
    fontVariant: ['tabular-nums'],
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 14,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  warnBox: {
    backgroundColor: colors.goldSoft,
    borderColor: colors.goldBorder,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 19,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  groupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  groupPillText: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '800',
  },
  matchTitle: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '900',
    marginTop: 10,
    letterSpacing: -0.2,
  },
  matchSub: {
    color: colors.muted,
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 19,
  },
  seatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  seatRank: {
    width: 18,
    color: colors.muted,
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  seatName: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '800',
  },
  seatValue: {
    color: colors.muted,
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 2,
  },
  yourSeat: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  swapBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    padding: 11,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  swapText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  codeChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
});
