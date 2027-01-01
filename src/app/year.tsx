import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShareableCard } from '@/components/ShareableCard';
import { Text } from '@/components/text';
import { Button, Card, EmptyState, IconButton } from '@/components/ui';
import { YearCard } from '@/components/YearCard';
import { csvFileName, exportEntriesCsv } from '@/lib/csv';
import { useStore, useT } from '@/lib/store';
import { ThemeColors, useThemedStyles } from '@/lib/theme';
import { yearRecapOf } from '@/lib/yearRecap';

/** "Dein Jahr 2026": year in review with a shareable image and CSV export. */
export default function YearScreen() {
  const styles = useThemedStyles(makeStyles);
  const { challenges, lang, meName } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const year = new Date().getFullYear();
  const recap = useMemo(() => yearRecapOf(challenges, year), [challenges, year]);
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvNote, setCsvNote] = useState<'ok' | 'error' | null>(null);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };

  const onCsv = async () => {
    if (csvBusy) return;
    setCsvBusy(true);
    setCsvNote(null);
    const outcome = await exportEntriesCsv(challenges, { year, lang, meName, t });
    setCsvNote(outcome.ok ? 'ok' : 'error');
    setCsvBusy(false);
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: Math.max(insets.bottom, 16) + 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <IconButton
            icon="chevron-back"
            onPress={goBack}
            accessibilityLabel={t('back')}
            testID="year-back"
          />
        </View>
        <Text style={styles.h1} testID="year-title">
          {t('yearTitle', { year })}
        </Text>

        {recap.totalEntries === 0 ? (
          <Card style={{ marginTop: 18 }} testID="year-empty">
            <EmptyState
              icon="calendar-outline"
              title={t('yearEmptyTitle', { year })}
              text={t('yearEmptyText', { year })}
            >
              <Button
                label={t('yearEmptyCta')}
                icon="add"
                onPress={() => router.push('/new')}
              />
            </EmptyState>
          </Card>
        ) : (
          <>
            <ShareableCard
              fileName={`duell-jahr-${year}`}
              testID="year-share-image"
              style={{ marginTop: 14 }}
            >
              <YearCard recap={recap} />
            </ShareableCard>

            <View style={styles.csvBox} testID="year-csv">
              <Button
                label={t('csvExport')}
                icon="document-text-outline"
                variant="secondary"
                disabled={csvBusy}
                onPress={onCsv}
                testID="year-csv-export"
              />
              <Text style={styles.csvHint}>{t('csvHint')}</Text>
              {csvNote === 'ok' ? (
                <Text style={styles.csvOk} testID="year-csv-note">
                  {t('csvExported', { file: csvFileName(year) })}
                </Text>
              ) : null}
              {csvNote === 'error' ? (
                <Text style={styles.csvErr} testID="year-csv-error">
                  {t('csvError')}
                </Text>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
    </View>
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
      marginLeft: -8,
    },
    h1: {
      color: colors.text,
      fontSize: 30,
      fontWeight: '900',
      letterSpacing: -0.5,
      marginTop: 8,
    },
    csvBox: {
      marginTop: 18,
      padding: 16,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    csvHint: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 10,
    },
    csvOk: {
      color: colors.ok,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 19,
      marginTop: 8,
    },
    csvErr: {
      color: colors.danger,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 19,
      marginTop: 8,
    },
  });
