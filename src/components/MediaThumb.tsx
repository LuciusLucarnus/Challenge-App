import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { LogMedia } from '@/lib/types';

/**
 * Small preview of a proof: the photo itself or a dark tile with a play
 * button for videos. Tapping is handled by the parent.
 */
export function MediaThumb({
  media,
  size = 52,
  round = 12,
  testID,
}: {
  media: LogMedia;
  size?: number;
  round?: number;
  testID?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const dim = { width: size, height: size, borderRadius: round };
  if (media.photo) {
    return (
      <Image
        source={{ uri: media.photo }}
        style={[styles.img, dim]}
        resizeMode="cover"
        testID={testID}
      />
    );
  }
  const circle = Math.round(size * 0.46);
  return (
    <View style={[styles.video, dim]} testID={testID}>
      <View
        style={[
          styles.playCircle,
          { width: circle, height: circle, borderRadius: circle / 2 },
        ]}
      >
        <Ionicons
          name="play"
          size={Math.round(size * 0.26)}
          color={colors.meText}
          style={{ marginLeft: 1 }}
        />
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    img: {
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    video: {
      backgroundColor: colors.surface3,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playCircle: {
      backgroundColor: colors.me,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
