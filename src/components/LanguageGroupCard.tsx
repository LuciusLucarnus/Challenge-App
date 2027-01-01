import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/text';
import { Avatar, Button, Card, IconButton, MIN_TAP } from '@/components/ui';
import { todayKey } from '@/lib/date';
import {
  inviteMessage,
  MAX_LANGUAGE_MEMBERS,
  memberLearnedOn,
  todayInfo,
} from '@/lib/language';
import { shareText } from '@/lib/shareText';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import type { LanguageCourse } from '@/lib/types';

function legacyCopyOnWeb(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

type InviteNote = 'copied' | 'shared' | 'error' | null;

/**
 * Group card: everyone in the course sees the same word on the same day.
 * Shows who learned today and lets the local player add friends, copy the
 * invite code or share the invite with the existing share sheet.
 */
export function LanguageGroupCard({ course }: { course: LanguageCourse }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const { lang, meName, addLanguageFriends } = useStore();
  const [friendName, setFriendName] = useState('');
  const [codeState, setCodeState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [inviteNote, setInviteNote] = useState<InviteNote>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const today = todayKey();
  const info = todayInfo(course, today);
  const wordReady = !!info.word;
  const canAdd = course.members.length < MAX_LANGUAGE_MEMBERS;
  const languageName = t(course.language === 'es' ? 'languageNameEs' : 'languageNameEn');

  const copyCode = async () => {
    let ok = false;
    try {
      await Clipboard.setStringAsync(course.code);
      ok = true;
    } catch {
      ok = false;
    }
    if (!ok && Platform.OS === 'web') ok = legacyCopyOnWeb(course.code);
    setCodeState(ok ? 'copied' : 'failed');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCodeState('idle'), 2200);
  };

  const shareInvite = async () => {
    setInviteNote(null);
    const outcome = await shareText(
      inviteMessage({ title: course.title, languageName, code: course.code, lang }),
    );
    if (!outcome.ok) {
      if (outcome.reason === 'cancelled') setInviteNote(null);
      else setInviteNote('error');
      return;
    }
    setInviteNote(outcome.method === 'clipboard' ? 'copied' : 'shared');
  };

  const addFriend = () => {
    const name = friendName.trim();
    if (!name) return;
    addLanguageFriends([name]);
    setFriendName('');
  };

  return (
    <Card style={{ marginTop: 14 }} testID="language-group-card">
      <View style={styles.titleRow}>
        <View style={styles.iconTile}>
          <Ionicons name="people-outline" size={18} color={colors.custom} />
        </View>
        <Text style={styles.title}>{t('languageGroupTitle')}</Text>
      </View>
      <Text style={styles.body}>
        {course.members.length > 1 ? t('languageGroupSameWord') : t('languageGroupSolo')}
      </Text>

      <View style={{ marginTop: 12, gap: 8 }}>
        {course.members.map((member) => {
          const isMe = member.id === 'me';
          const displayName = isMe ? `${meName} (${t('you')})` : member.name;
          const learned = wordReady && memberLearnedOn(course, member, info.day);
          const status = !wordReady
            ? t('languageGroupWaiting')
            : learned
              ? t('languageGroupTodayLearned')
              : t('languageGroupTodayOpen');
          return (
            <View
              key={member.id}
              style={styles.memberRow}
              testID={`language-member-${member.id}`}
            >
              <Avatar name={isMe ? meName : member.name} side={isMe ? 'me' : member.id} size={34} />
              <Text style={styles.memberName} numberOfLines={2}>
                {displayName}
              </Text>
              <View style={styles.status}>
                <Ionicons
                  name={learned ? 'checkmark-circle' : 'ellipse-outline'}
                  size={15}
                  color={learned ? colors.ok : colors.faint}
                />
                <Text
                  style={[styles.statusText, learned && { color: colors.ok }]}
                  testID={`language-member-status-${member.id}`}
                >
                  {status}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {canAdd ? (
        <View style={styles.addRow}>
          <TextInput
            value={friendName}
            onChangeText={setFriendName}
            placeholder={t('languageFriendPlaceholder')}
            placeholderTextColor={colors.faint}
            selectionColor={colors.me}
            style={styles.input}
            maxLength={20}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={addFriend}
            testID="language-friend-input"
          />
          <IconButton
            icon="add"
            size={44}
            onPress={addFriend}
            disabled={!friendName.trim()}
            color={colors.meText}
            bg={friendName.trim() ? colors.me : colors.surface2}
            borderColor={friendName.trim() ? colors.me : colors.border}
            accessibilityLabel={t('languageFriendAddCta')}
            testID="language-friend-add"
          />
        </View>
      ) : null}

      <View style={styles.inviteBox}>
        <View style={styles.inviteTop}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.inviteLabel}>{t('inviteLabel')}</Text>
            <Text style={styles.code} selectable testID="language-invite-code">
              {course.code}
            </Text>
          </View>
          <View style={styles.demoTag}>
            <Text style={styles.demoTagText}>DEMO</Text>
          </View>
        </View>
        <Text style={styles.inviteHint}>{t('languageGroupDemoHint')}</Text>
        <View style={styles.inviteButtons}>
          <Button
            label={codeState === 'copied' ? t('codeCopied') : t('copyCode')}
            icon={codeState === 'copied' ? 'checkmark' : 'copy-outline'}
            variant="secondary"
            small
            onPress={copyCode}
            testID="language-invite-copy"
          />
          <Button
            label={t('languageInviteShare')}
            icon="share-outline"
            variant="secondary"
            small
            onPress={shareInvite}
            testID="language-invite-share"
          />
        </View>
        {codeState === 'failed' ? (
          <Text style={styles.inviteError} testID="language-invite-copy-error">
            {t('copyFailed')}
          </Text>
        ) : null}
        {inviteNote ? (
          <Text
            style={[styles.inviteNote, inviteNote === 'error' && { color: colors.danger }]}
            testID="language-invite-note"
          >
            {inviteNote === 'copied'
              ? t('languageInviteShared')
              : inviteNote === 'shared'
                ? t('languageInviteSent')
                : t('languageInviteError')}
          </Text>
        ) : null}
      </View>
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
    memberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 44,
    },
    memberName: {
      flex: 1,
      color: colors.text,
      fontSize: 15,
      fontWeight: '700',
      lineHeight: 20,
    },
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      flexShrink: 1,
      justifyContent: 'flex-end',
      maxWidth: '48%',
    },
    statusText: {
      color: colors.faint,
      fontSize: 12.5,
      fontWeight: '700',
      lineHeight: 17,
      flexShrink: 1,
      textAlign: 'right',
    },
    addRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 12,
    },
    input: {
      flex: 1,
      minWidth: 0,
      minHeight: MIN_TAP,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.borderInput,
      paddingHorizontal: 12,
      paddingVertical: 8,
      color: colors.text,
      fontSize: 15.5,
      fontWeight: '600',
    },
    inviteBox: {
      marginTop: 14,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    inviteTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    inviteLabel: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
    },
    code: {
      color: colors.text,
      fontSize: 24,
      fontWeight: '900',
      letterSpacing: 3.5,
      marginTop: 2,
    },
    demoTag: {
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.customSoft,
      borderWidth: 1,
      borderColor: colors.border,
      alignSelf: 'flex-start',
    },
    demoTagText: {
      color: colors.custom,
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 1,
    },
    inviteHint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 8,
    },
    inviteButtons: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 12,
    },
    inviteError: {
      color: colors.danger,
      fontSize: 12.5,
      fontWeight: '700',
      marginTop: 8,
    },
    inviteNote: {
      color: colors.ok,
      fontSize: 12.5,
      fontWeight: '700',
      lineHeight: 18,
      marginTop: 8,
    },
  });
