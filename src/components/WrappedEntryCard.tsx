import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { loc } from '@/lib/i18n';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';
import { wrappedAvailable } from '@/lib/wrapped';

/**
 * Entry to the Challenge Wrapped on the challenge page. Running and finished
 * challenges have a review; challenges that did not start yet do not.
 */
export function WrappedEntryCard({ challenge }: { challenge: Challenge }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { lang } = useStore();
  const t = useT();
  const router = useRouter();
  if (!wrappedAvailable(challenge)) return null;
  const title = loc(challenge.title, lang);
  return (
    <Card
      onPress={() => router.push({ pathname: '/wrapped/[id]', params: { id: challenge.id } })}
      accessibilityLabel={`${t('wrappedTitle')}. ${t('wrappedEntrySub', { title })}`}
      testID="wrapped-entry"
      style={styles.card}
    >
      <View style={styles.iconBox}>
        <Ionicons name="sparkles-outline" size={19} color={colors.gold} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.title}>{t('wrappedTitle')}</Text>
        <Text style={styles.sub}>{t('wrappedEntrySub', { title })}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.faint} />
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      marginTop: 16,
      padding: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    title: {
      color: colors.text,
      fontSize: 15.5,
      fontWeight: '900',
    },
    sub: {
      color: colors.muted,
      fontSize: 12.5,
      fontWeight: '500',
      lineHeight: 18,
      marginTop: 2,
    },
  });
