import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/lib/theme';

/**
 * Lives as a row of hearts: filled hearts are lives left, outlines are lost
 * lives. Filled hearts use the player accent (lime for "me", blue for rival).
 */
export function LivesPips({
  total,
  remaining,
  tone,
  size = 14,
  testID,
}: {
  total: number;
  remaining: number;
  tone: 'me' | 'rival';
  size?: number;
  testID?: string;
}) {
  const colors = useColors();
  const left = Math.max(0, Math.min(total, remaining));
  const fill = tone === 'me' ? colors.me : colors.rival;
  return (
    <View style={styles.row} testID={testID} accessible={false}>
      {Array.from({ length: Math.max(0, total) }, (_, i) => (
        <Ionicons
          key={i}
          name={i < left ? 'heart' : 'heart-outline'}
          size={size}
          color={i < left ? fill : colors.borderStrong}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 2,
  },
});
