import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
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
  EmptyState,
  FieldLabel,
  IconButton,
  useInputStyle,
} from '@/components/ui';
import { SECRET_LANGUAGES, languageMeta, wordCount } from '@/lib/language';
import { TKey } from '@/lib/i18n';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import type { SecretLanguage } from '@/lib/types';

const MAX_FRIENDS = 5;

export default function NewLanguageScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const inputStyle = useInputStyle();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { language: existing, meName, createLanguage, lang } = useStore();

  const [target, setTarget] = useState<SecretLanguage>('es');
  const [title, setTitle] = useState(() => t('languageTitle'));
  const [friends, setFriends] = useState<string[]>(['']);
  const [error, setError] = useState<TKey | null>(null);
  // Learning the language the interface already uses gives no new meaning.
  const choices = SECRET_LANGUAGES.filter((item) => item.id !== lang);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const edit = (fn: () => void) => {
    if (error) setError(null);
    fn();
  };

  const setFriendAt = (index: number, value: string) => {
    edit(() => setFriends((prev) => prev.map((name, i) => (i === index ? value : name))));
  };

  const addFriendField = () => {
    edit(() => setFriends((prev) => (prev.length >= MAX_FRIENDS ? prev : [...prev, ''])));
  };

  const removeFriendAt = (index: number) => {
    edit(() =>
      setFriends((prev) =>
        prev.length <= 1 ? prev.map((name, i) => (i === index ? '' : name)) : prev.filter((_, i) => i !== index),
      ),
    );
  };

  const friendCount = friends.filter((name) => name.trim().length > 0).length;
  const people = 1 + friendCount;

  const submit = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('errLanguageName');
      return;
    }
    createLanguage({
      language: target,
      title: cleanTitle,
      friends: friends.map((name) => name.trim()).filter(Boolean),
    });
    router.replace('/language');
  };

  const topBar = (
    <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
      <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} />
      <Text style={styles.topTitle}>{t('languageLabel')}</Text>
      <View style={{ width: 40 }} />
    </View>
  );

  if (existing) {
    return (
      <View style={styles.root}>
        {topBar}
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Card style={{ marginTop: 8 }} testID="language-new-existing">
            <EmptyState
              icon="chatbubbles-outline"
              title={t('languageExistsTitle')}
              text={t('languageExistsBody')}
            >
              <Button
                label={t('languageOpenCourse')}
                icon="arrow-forward"
                onPress={() => router.replace('/language')}
                testID="language-existing-open"
              />
              <Button
                label={t('languageOpenSettings')}
                icon="settings-outline"
                variant="secondary"
                onPress={() => router.replace('/profile')}
                testID="language-existing-settings"
                style={{ marginTop: 8 }}
              />
            </EmptyState>
          </Card>
        </ScrollView>
      </View>
    );
  }

  const selectedMeta = languageMeta(target);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {topBar}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.kicker}>{t('languageNewKicker')}</Text>
        <Text style={styles.h1}>{t('languageNewTitle')}</Text>
        <Text style={styles.intro}>{t('languageIntro')}</Text>

        <View style={styles.ruleBox}>
          <Ionicons name="restaurant-outline" size={19} color={colors.custom} />
          <Text style={styles.ruleText}>{t('languageRule')}</Text>
        </View>

        <View style={{ marginTop: 20 }}>
          <FieldLabel>{t('languagePickLabel')}</FieldLabel>
          <View style={styles.pickRow} testID="language-pick">
            {choices.map((item) => {
              const selected = target === item.id;
              const name = t(item.id === 'es' ? 'languageNameEs' : 'languageNameEn');
              return (
                <Pressable
                  key={item.id}
                  onPress={() => edit(() => setTarget(item.id))}
                  accessibilityRole="radio"
                  accessibilityLabel={`${name}, ${item.native}, ${t('languageDay1Today', { word: item.day1 })}`}
                  aria-checked={selected}
                  accessibilityState={{ checked: selected }}
                  testID={`language-pick-${item.id}`}
                  style={({ pressed }) => [
                    styles.pickCard,
                    selected && styles.pickCardActive,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <View style={styles.pickTop}>
                    <View style={[styles.badge, selected && { backgroundColor: colors.custom }]}>
                      <Text
                        style={[styles.badgeText, selected && { color: colors.bg }]}
                        maxScale={1.2}
                      >
                        {item.badge}
                      </Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={19} color={colors.custom} />
                    ) : null}
                  </View>
                  <Text style={styles.pickName}>{name}</Text>
                  <Text style={styles.pickNative}>{item.native}</Text>
                  <Text style={styles.pickDay}>
                    {t('languageDay1Today', { word: item.day1 })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hint}>
            {t('languagePickHint', { word: selectedMeta.day1 })}
          </Text>
          <Text style={styles.ready} testID="language-words-ready">
            {t('languageWordsReady', { n: wordCount(target) })}
          </Text>
        </View>

        <View style={{ marginTop: 20 }}>
          <FieldLabel>{t('nameLabel')}</FieldLabel>
          <TextInput
            value={title}
            onChangeText={(value) => edit(() => setTitle(value))}
            placeholder={t('languageNewTitle')}
            placeholderTextColor={colors.faint}
            selectionColor={colors.me}
            style={inputStyle}
            maxLength={40}
            testID="language-title-input"
          />
          {error ? (
            <Text style={styles.error} testID="language-new-error">
              {t(error)}
            </Text>
          ) : null}
          <Text style={styles.hint} testID="language-your-name-hint">
            {t('languageYourNameHint', { name: meName })}
          </Text>
        </View>

        <View style={{ marginTop: 20 }}>
          <FieldLabel>{t('languageFriendsLabel')}</FieldLabel>
          <View style={{ gap: 8, marginTop: 2 }}>
            {friends.map((name, index) => (
              <View key={index} style={styles.friendRow}>
                <TextInput
                  value={name}
                  onChangeText={(value) => setFriendAt(index, value)}
                  placeholder={t('languageFriendPlaceholder')}
                  placeholderTextColor={colors.faint}
                  selectionColor={colors.me}
                  style={[inputStyle, { flex: 1, minWidth: 0, minHeight: 48 }]}
                  maxLength={20}
                  autoCapitalize="words"
                  testID={`language-friend-${index}`}
                />
                {friends.length > 1 ? (
                  <IconButton
                    icon="close"
                    size={36}
                    onPress={() => removeFriendAt(index)}
                    color={colors.muted}
                    bg="transparent"
                    borderColor="transparent"
                    accessibilityLabel={t('close')}
                    testID={`language-friend-remove-${index}`}
                  />
                ) : null}
              </View>
            ))}
          </View>
          {friends.length < MAX_FRIENDS ? (
            <Pressable
              onPress={addFriendField}
              accessibilityRole="button"
              accessibilityLabel={t('languageAddFriend')}
              testID="language-friend-add"
              style={({ pressed }) => [styles.addRow, pressed && { opacity: 0.6 }]}
            >
              <Ionicons name="person-add-outline" size={16} color={colors.me} />
              <Text style={styles.addRowText}>{t('languageAddFriend')}</Text>
            </Pressable>
          ) : null}
          <Text style={styles.hint} testID="language-friends-hint">
            {friendCount > 0
              ? `${t('languageFriendsActive', { n: people })} · ${t('languageGroupSameWord')}`
              : t('languageFriendsHint')}
          </Text>
        </View>

        <Button
          label={t('languageStartCta')}
          icon="chatbubbles-outline"
          onPress={submit}
          testID="language-new-submit"
          style={{ marginTop: 22 }}
        />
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
      paddingHorizontal: 14,
      paddingBottom: 6,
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
      paddingTop: 8,
      paddingBottom: 40,
    },
    kicker: {
      color: colors.custom,
      fontSize: 11.5,
      fontWeight: '800',
      letterSpacing: 1,
      textTransform: 'uppercase',
    },
    h1: {
      color: colors.text,
      fontSize: 30,
      fontWeight: '900',
      letterSpacing: -0.6,
      lineHeight: 36,
      marginTop: 4,
    },
    intro: {
      color: colors.muted,
      fontSize: 15,
      lineHeight: 22,
      fontWeight: '500',
      marginTop: 8,
    },
    ruleBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginTop: 14,
      padding: 12,
      borderRadius: radius.lg,
      backgroundColor: colors.customSoft,
      borderWidth: 1,
      borderColor: colors.border,
    },
    ruleText: {
      flex: 1,
      color: colors.text,
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '600',
    },
    pickRow: {
      flexDirection: 'row',
      gap: 10,
    },
    pickCard: {
      flex: 1,
      minWidth: 0,
      minHeight: 132,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 12,
    },
    pickCardActive: {
      borderColor: colors.custom,
      backgroundColor: colors.customSoft,
    },
    pickTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 26,
    },
    badge: {
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    badgeText: {
      color: colors.muted,
      fontSize: 10.5,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
    pickName: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '800',
      marginTop: 8,
      lineHeight: 23,
    },
    pickNative: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '600',
      marginTop: 1,
    },
    pickDay: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '600',
      lineHeight: 17,
      marginTop: 8,
    },
    hint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 8,
    },
    ready: {
      color: colors.custom,
      fontSize: 12.5,
      fontWeight: '700',
      lineHeight: 18,
      marginTop: 6,
    },
    error: {
      color: colors.danger,
      fontSize: 13,
      fontWeight: '700',
      marginTop: 6,
    },
    friendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    addRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      alignSelf: 'flex-start',
      paddingRight: 8,
    },
    addRowText: {
      color: colors.me,
      fontSize: 14,
      fontWeight: '700',
    },
  });
