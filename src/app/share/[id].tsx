import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ResultCard } from '@/components/ResultCard';
import { ShareableCard } from '@/components/ShareableCard';
import { Button, Card, EmptyState, IconButton } from '@/components/ui';
import { useStore, useT } from '@/lib/store';
import { ThemeColors, useThemedStyles } from '@/lib/theme';

export default function ShareResultScreen() {
  const styles = useThemedStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { challenges } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const challenge = challenges.find((c) => c.id === id);
  const finished = challenge?.status === 'finished';

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 10,
          paddingHorizontal: 18,
          paddingBottom: Math.max(insets.bottom, 20) + 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <IconButton
            icon="close"
            onPress={goBack}
            accessibilityLabel={t('close')}
            testID="share-close"
          />
        </View>

        {challenge && finished ? (
          <>
            <ShareableCard
              fileName={`duell-ergebnis-${challenge.code || challenge.id}`}
              testID="result-share-image"
            >
              <ResultCard challenge={challenge} />
            </ShareableCard>
            <Button
              label={t('shareBack')}
              icon="arrow-back"
              variant="secondary"
              onPress={goBack}
              style={{ marginTop: 14 }}
            />
          </>
        ) : (
          <Card style={{ marginTop: 20 }}>
            <EmptyState
              icon="trophy-outline"
              title={t('notFound')}
              text={t('notFoundText')}
            >
              <Button label={t('toHome')} icon="home-outline" onPress={() => router.replace('/')} />
            </EmptyState>
          </Card>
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
    marginBottom: 8,
  },
});
