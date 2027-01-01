import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { TKey } from '@/lib/i18n';
import { useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Log, ReviewStatus } from '@/lib/types';

interface StatusMeta {
  key: TKey;
  color: string;
  soft: string;
  border: string;
  icon: 'checkmark-circle' | 'alert-circle';
}

function statusMeta(colors: ThemeColors): Record<ReviewStatus, StatusMeta> {
  return {
    confirmed: {
      key: 'confirmedBy',
      color: colors.ok,
      soft: colors.okSoft,
      border: colors.okBorder,
      icon: 'checkmark-circle',
    },
    disputed: {
      key: 'disputedBy',
      color: colors.danger,
      soft: colors.dangerSoft,
      border: colors.dangerBorder,
      icon: 'alert-circle',
    },
  };
}

function ReviewAction({
  label,
  icon,
  active,
  color,
  soft,
  border,
  onPress,
  testID,
}: {
  label: string;
  icon: StatusMeta['icon'];
  active: boolean;
  color: string;
  soft: string;
  border: string;
  onPress: () => void;
  testID: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={active}
      accessibilityState={{ selected: active }}
      testID={testID}
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: active ? soft : colors.surface2,
          borderColor: active ? border : colors.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={14} color={active ? color : colors.muted} />
      <Text style={[styles.actionLabel, { color: active ? color : colors.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Another player confirms or disputes an entry. In the prototype every side
 * can be reviewed; the reviewer is the side that did not log the entry
 * (for group challenges: the local player, or the first opponent for own logs).
 */
export function ReviewBar({
  log,
  reviewerName,
  editable,
  onChange,
}: {
  log: Log;
  reviewerName: string;
  editable: boolean;
  onChange: (status: ReviewStatus | null) => void;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const status = log.review?.status;

  const meta = status ? statusMeta(colors)[status] : null;
  const statusPill = meta ? (
    <View style={[styles.pill, { backgroundColor: meta.soft, borderColor: meta.border }]}>
      <Ionicons name={meta.icon} size={14} color={meta.color} />
      <Text style={[styles.pillText, { color: meta.color }]}>
        {t(meta.key, { name: reviewerName })}
      </Text>
    </View>
  ) : null;

  if (!editable) return statusPill;

  return (
    <View style={{ gap: 6 }}>
      {statusPill}
      <View style={styles.row}>
        <ReviewAction
          label={t('confirm')}
          icon="checkmark-circle"
          active={status === 'confirmed'}
          color={colors.ok}
          soft={colors.okSoft}
          border={colors.okBorder}
          onPress={() => onChange(status === 'confirmed' ? null : 'confirmed')}
          testID={`review-confirm-${log.id}`}
        />
        <ReviewAction
          label={t('dispute')}
          icon="alert-circle"
          active={status === 'disputed'}
          color={colors.danger}
          soft={colors.dangerSoft}
          border={colors.dangerBorder}
          onPress={() => onChange(status === 'disputed' ? null : 'disputed')}
          testID={`review-dispute-${log.id}`}
        />
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  action: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  actionLabel: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    maxWidth: '100%',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
  },
});
