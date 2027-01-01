import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { LanguageTodayCard } from '@/components/LanguageTodayCard';
import { SectionLabel } from '@/components/ui';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';

/**
 * Home block for the secret language. Without a course it is an entry card
 * named "Geheimsprache 2027"; with a course it shows the word of the day.
 */
export function LanguageHomeCard() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const router = useRouter();
  const { language } = useStore();

  return (
    <>
      <SectionLabel style={{ marginTop: 22 }}>{t('languageLabel')}</SectionLabel>
      {language ? (
        <View style={{ marginTop: 10 }}>
          <LanguageTodayCard course={language} showOpen />
        </View>
      ) : (
        <Pressable
          onPress={() => router.push('/language/new')}
          accessibilityRole="button"
          accessibilityLabel={`${t('languageTitle')}. ${t('languageHomeSub')}`}
          testID="open-language-home"
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.75 }]}
        >
          <View style={styles.icon}>
            <Ionicons name="chatbubbles-outline" size={21} color={colors.custom} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title}>{t('languageTitle')}</Text>
            <Text style={styles.sub}>{t('languageHomeSub')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.faint} />
        </Pressable>
      )}
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 64,
      marginTop: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    icon: {
      width: 42,
      height: 42,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.customSoft,
      borderWidth: 1,
      borderColor: colors.border,
    },
    title: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '800',
    },
    sub: {
      color: colors.muted,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 2,
    },
  });
