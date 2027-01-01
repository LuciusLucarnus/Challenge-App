import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';

/**
 * Calm price notice shown before a film challenge starts and while the daily
 * clip switch is on: 720p stays free, sharper exports are a one-time upgrade.
 */
export function FilmPriceNotice({ testID = 'film-price-notice' }: { testID?: string }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  return (
    <View style={styles.box} testID={testID}>
      <Ionicons name="information-circle-outline" size={20} color={colors.me} />
      <Text style={styles.text}>{t('filmPriceNotice')}</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginTop: 10,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    text: {
      flex: 1,
      color: colors.text,
      fontSize: 14.5,
      lineHeight: 21,
      fontWeight: '600',
    },
  });
