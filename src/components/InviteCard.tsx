import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Card } from '@/components/ui';
import { useT } from '@/lib/store';
import { ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { Challenge } from '@/lib/types';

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

/**
 * Shows the invite code of a challenge with a copy button. Everything is
 * local in the prototype; the code is only used by the "Join" screen on this
 * device.
 */
export function InviteCard({ challenge }: { challenge: Challenge }) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const t = useT();
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    let ok = false;
    try {
      await Clipboard.setStringAsync(challenge.code);
      ok = true;
    } catch {
      ok = false;
    }
    if (!ok && Platform.OS === 'web') ok = legacyCopyOnWeb(challenge.code);
    setState(ok ? 'copied' : 'failed');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2200);
  };

  return (
    <Card style={styles.card} testID="invite-card">
      <View style={styles.row}>
        <View style={styles.iconBox}>
          <Ionicons name="key-outline" size={18} color={colors.coral} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.label}>{t('inviteLabel')}</Text>
          <Text style={styles.code} selectable testID="invite-code">
            {challenge.code}
          </Text>
        </View>
        <View style={styles.demoTag}>
          <Text style={styles.demoTagText}>DEMO</Text>
        </View>
      </View>
      <View style={styles.footer}>
        <Text style={styles.hint}>{t('inviteHint')}</Text>
      </View>
      <Button
        label={state === 'copied' ? t('codeCopied') : t('copyCode')}
        icon={state === 'copied' ? 'checkmark' : 'copy-outline'}
        variant="secondary"
        small
        onPress={copy}
        testID="invite-copy"
        style={{ marginTop: 12, alignSelf: 'flex-start' }}
      />
      {state === 'failed' ? (
        <Text style={styles.error} testID="invite-copy-error">
          {t('copyFailed')}
        </Text>
      ) : null}
    </Card>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.coralSoft,
    borderWidth: 1,
    borderColor: colors.coralBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  code: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 4,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  demoTag: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: colors.coralSoft,
    borderWidth: 1,
    borderColor: colors.coralBorder,
    alignSelf: 'flex-start',
  },
  demoTagText: {
    color: colors.coral,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  footer: {
    marginTop: 10,
  },
  hint: {
    color: colors.faint,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
  },
  error: {
    color: colors.danger,
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 8,
  },
});
