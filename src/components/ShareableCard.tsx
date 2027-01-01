import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useRef, useState } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from '@/components/text';
import ViewShot, { ViewShotRef } from 'react-native-view-shot';
import { Button } from '@/components/ui';
import { shareCardImage } from '@/lib/shareImage';
import { useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';

type ShareNote = { ok: true; file: string } | { ok: false };

/**
 * Wraps a card that can be shared as a PNG image. Native opens the system
 * share sheet, web downloads the image. If the capture fails, a clear hint
 * points to the screenshot fallback.
 */
export function ShareableCard({
  children,
  fileName,
  testID,
  style,
}: {
  children: React.ReactNode;
  /** File name without extension, e.g. "duell-ergebnis-STRAF5". */
  fileName: string;
  testID: string;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const shotRef = useRef<ViewShotRef>(null);
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<ShareNote | null>(null);

  const onShare = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const uri = await shotRef.current?.capture();
      const outcome = await shareCardImage(uri, fileName);
      setNote(outcome.ok ? { ok: true, file: outcome.fileName } : { ok: false });
    } catch {
      setNote({ ok: false });
    }
    setBusy(false);
  };

  return (
    <View style={style}>
      <ViewShot
        ref={shotRef}
        options={
          Platform.OS === 'web'
            ? { format: 'png', quality: 1, result: 'data-uri' }
            : { format: 'png', quality: 1, result: 'tmpfile' }
        }
      >
        {children}
      </ViewShot>
      <Button
        label={t('shareImage')}
        icon="share-outline"
        variant="secondary"
        disabled={busy}
        onPress={onShare}
        testID={testID}
        style={{ marginTop: 12 }}
      />
      {note?.ok && Platform.OS === 'web' ? (
        <Text style={styles.ok} testID={`${testID}-note`}>
          {t('shareImageSaved', { file: note.file })}
        </Text>
      ) : null}
      {note && !note.ok ? (
        <View style={styles.errBox} testID={`${testID}-hint`}>
          <Ionicons name="alert-circle" size={16} color={colors.danger} />
          <Text style={styles.errText}>{t('shareImageError')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  ok: {
    color: colors.ok,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
    marginTop: 10,
    textAlign: 'center',
  },
  errBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    padding: 11,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
});
