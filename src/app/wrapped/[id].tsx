import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import { ShareableCard } from '@/components/ShareableCard';
import { Button, Card, EmptyState, IconButton } from '@/components/ui';
import { WrappedCard, WrappedPremiumCard } from '@/components/WrappedCard';
import { loc, TKey } from '@/lib/i18n';
import { pickWrappedPhoto } from '@/lib/media';
import { WRAPPED_PRICE_USD, formatUsd, wrappedUnlocked } from '@/lib/purchases';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import {
  WRAPPED_MAX_PHOTOS,
  WRAPPED_PALETTES,
  wrappedAvailable,
  wrappedCardKinds,
  wrappedPaletteOf,
  wrappedStats,
} from '@/lib/wrapped';

const COLOR_KEYS: Record<string, TKey> = {
  lime: 'wrappedColorLime',
  coral: 'wrappedColorCoral',
  ocean: 'wrappedColorOcean',
  gold: 'wrappedColorGold',
  violet: 'wrappedColorViolet',
};

/**
 * Challenge Wrapped: a review of the challenge for finished and running
 * challenges. The simple card is free and can be shared as an image. The
 * premium version (one-time purchase) adds own photos, own colors and a deck
 * of cards with a nicer graphic. Works for every tracker type.
 */
export default function WrappedScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { challenges, lang, purchases, wrappedLooks, setWrappedLook } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [cardIndex, setCardIndex] = useState(0);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState(false);

  const challenge = challenges.find((c) => c.id === id);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else if (challenge) router.replace({ pathname: '/challenge/[id]', params: { id: challenge.id } });
    else router.replace('/');
  };

  const topBar = (
    <View style={styles.topBar}>
      <IconButton icon="chevron-back" onPress={goBack} accessibilityLabel={t('back')} testID="wrapped-back" />
      <Text style={styles.topTitle} testID="wrapped-header">
        {t('wrappedTitle')}
      </Text>
      <View style={{ width: 48 }} />
    </View>
  );

  if (!challenge) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 10, paddingHorizontal: 20 }]}>
        {topBar}
        <Card style={{ marginTop: 20 }}>
          <EmptyState icon="sparkles-outline" title={t('notFound')} text={t('notFoundText')}>
            <Button label={t('toHome')} icon="home-outline" onPress={() => router.replace('/')} />
          </EmptyState>
        </Card>
      </View>
    );
  }

  if (!wrappedAvailable(challenge)) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 10, paddingHorizontal: 20 }]}>
        {topBar}
        <Card style={{ marginTop: 20 }}>
          <EmptyState
            icon="sparkles-outline"
            title={t('wrappedNotStartedTitle')}
            text={t('wrappedNotStartedText')}
          />
          <Button label={t('back')} icon="arrow-back" variant="secondary" onPress={goBack} />
        </Card>
      </View>
    );
  }

  const stats = wrappedStats(challenge);
  const title = loc(challenge.title, lang);
  const premium = wrappedUnlocked(purchases, challenge.id);
  const look = wrappedLooks[challenge.id];
  const palette = wrappedPaletteOf(look?.color);
  const photos = look?.photos ?? [];
  const kinds = wrappedCardKinds(stats);
  const index = Math.min(cardIndex, kinds.length - 1);
  const kind = kinds[index];
  const photo = photos.length > 0 ? photos[index % photos.length] : undefined;
  const slug = (challenge.code || challenge.id).toLowerCase();
  const price = formatUsd(WRAPPED_PRICE_USD, lang);

  const addPhoto = async () => {
    if (photoBusy || photos.length >= WRAPPED_MAX_PHOTOS) return;
    setPhotoError(false);
    setPhotoBusy(true);
    const res = await pickWrappedPhoto();
    setPhotoBusy(false);
    if (!res.ok) {
      if (res.reason !== 'cancelled') setPhotoError(true);
      return;
    }
    setWrappedLook(challenge.id, {
      ...look,
      photos: [...photos, res.photo].slice(0, WRAPPED_MAX_PHOTOS),
    });
  };

  const removePhoto = (at: number) => {
    setPhotoError(false);
    setWrappedLook(challenge.id, { ...look, photos: photos.filter((_, i) => i !== at) });
  };

  const setColor = (colorId: string) => {
    setWrappedLook(challenge.id, { ...look, color: colorId });
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 10,
          paddingHorizontal: 20,
          paddingBottom: Math.max(insets.bottom, 20) + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {topBar}

        <Text style={styles.h1}>{title}</Text>
        <Text style={styles.sub}>{t('wrappedEntrySub', { title })}</Text>

        <View style={{ marginTop: 16 }}>
          <ShareableCard fileName={`duell-wrapped-${slug}`} testID="wrapped-share-image">
            <WrappedCard challenge={challenge} stats={stats} />
          </ShareableCard>
        </View>

        {!premium ? (
          <Card style={styles.panel} testID="wrapped-upsell">
            <View style={styles.panelHead}>
              <View style={styles.panelIcon}>
                <Ionicons name="sparkles" size={20} color={colors.gold} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.panelTitle}>{t('wrappedPremiumTitle')}</Text>
                <Text style={styles.panelPrice}>{t('wrappedPremiumBadge', { price })}</Text>
              </View>
            </View>
            <Text style={styles.panelDesc}>{t('wrappedPremiumDesc')}</Text>
            <Button
              label={t('wrappedPremiumCta', { price })}
              icon="sparkles-outline"
              onPress={() =>
                router.push({
                  pathname: '/paywall',
                  params: { product: 'wrapped', id: challenge.id },
                })
              }
              testID="wrapped-upsell-cta"
              style={{ marginTop: 12 }}
            />
            <Text style={styles.panelNote}>{t('wrappedPremiumNote')}</Text>
          </Card>
        ) : (
          <Card style={styles.panel} testID="wrapped-premium">
            <View style={styles.panelHead}>
              <View style={styles.panelIcon}>
                <Ionicons name="sparkles" size={20} color={colors.gold} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.panelTitle}>{t('wrappedPremiumTitle')}</Text>
                <View style={styles.ownedRow}>
                  <Ionicons name="checkmark-circle" size={15} color={colors.ok} />
                  <Text style={styles.ownedText} testID="wrapped-premium-owned">
                    {t('wrappedPremiumOwnedBadge')}
                  </Text>
                </View>
              </View>
            </View>

            <Text style={styles.fieldLabel}>{t('wrappedColorsLabel')}</Text>
            <View style={styles.swatches} accessibilityRole="radiogroup">
              {WRAPPED_PALETTES.map((item) => {
                const selected = palette.id === item.id;
                const name = t(COLOR_KEYS[item.id] ?? 'wrappedColorLime');
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setColor(item.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={name}
                    testID={`wrapped-color-${item.id}`}
                    style={({ pressed }) => [styles.swatchHit, pressed && { opacity: 0.75 }]}
                  >
                    <View
                      style={[
                        styles.swatch,
                        { backgroundColor: item.bg, borderColor: selected ? colors.text : colors.border },
                        selected && styles.swatchOn,
                      ]}
                    >
                      <View style={[styles.swatchDot, { backgroundColor: item.accent }]} />
                      {selected ? (
                        <Ionicons name="checkmark" size={15} color={item.text} style={styles.swatchCheck} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>{t('wrappedPhotosLabel')}</Text>
            <Text style={styles.photoHint}>{t('wrappedPhotoHint')}</Text>
            <View style={styles.photoRow}>
              {photos.map((photoUri, i) => (
                <View key={`${i}-${photoUri.slice(-16)}`} style={styles.photoThumbWrap}>
                  <Image
                    source={{ uri: photoUri }}
                    style={styles.photoThumb}
                    resizeMode="cover"
                    accessibilityIgnoresInvertColors
                  />
                  <Pressable
                    onPress={() => removePhoto(i)}
                    accessibilityRole="button"
                    accessibilityLabel={t('wrappedPhotoRemove')}
                    testID={`wrapped-photo-remove-${i}`}
                    style={({ pressed }) => [styles.photoRemove, pressed && { opacity: 0.75 }]}
                  >
                    <View style={styles.photoRemoveDot}>
                      <Ionicons name="close" size={15} color={colors.meText} />
                    </View>
                  </Pressable>
                </View>
              ))}
              {photos.length < WRAPPED_MAX_PHOTOS ? (
                <Pressable
                  onPress={() => void addPhoto()}
                  disabled={photoBusy}
                  accessibilityRole="button"
                  accessibilityLabel={t('wrappedPhotoAdd')}
                  testID="wrapped-photo-add"
                  style={({ pressed }) => [styles.photoAdd, pressed && { opacity: 0.75 }]}
                >
                  <Ionicons name="add" size={24} color={colors.me} />
                  <Text style={styles.photoAddText}>{t('wrappedPhotoAdd')}</Text>
                </Pressable>
              ) : null}
            </View>
            {photoError ? (
              <Text style={styles.errorText} testID="wrapped-photo-error">
                {t('wrappedPhotoError')}
              </Text>
            ) : null}

            <View style={{ marginTop: 18 }}>
              <ShareableCard
                fileName={`duell-wrapped-${slug}-${index + 1}`}
                testID="wrapped-premium-share"
              >
                <WrappedPremiumCard
                  challenge={challenge}
                  stats={stats}
                  kind={kind}
                  palette={palette}
                  photo={photo}
                />
              </ShareableCard>
            </View>

            <View style={styles.deckNav}>
              <Button
                label={t('wrappedPrevCard')}
                icon="chevron-back"
                variant="secondary"
                small
                disabled={index === 0}
                onPress={() => setCardIndex(Math.max(0, index - 1))}
                testID="wrapped-prev"
                style={{ flex: 1 }}
              />
              <Button
                label={t('wrappedNextCard')}
                variant="secondary"
                small
                disabled={index === kinds.length - 1}
                onPress={() => setCardIndex(Math.min(kinds.length - 1, index + 1))}
                testID="wrapped-next"
                style={{ flex: 1 }}
              />
            </View>
            <Text style={styles.deckCount} testID="wrapped-card-count">
              {t('wrappedCardCount', { i: index + 1, n: kinds.length })}
            </Text>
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
      gap: 4,
      marginLeft: -8,
      marginBottom: 6,
    },
    topTitle: {
      flex: 1,
      color: colors.text,
      fontSize: 17,
      fontWeight: '800',
      textAlign: 'center',
    },
    h1: {
      color: colors.text,
      fontSize: 28,
      fontWeight: '900',
      letterSpacing: -0.5,
      marginTop: 6,
    },
    sub: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: '500',
      lineHeight: 20,
      marginTop: 4,
    },
    panel: {
      marginTop: 18,
      padding: 16,
    },
    panelHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    panelIcon: {
      width: 42,
      height: 42,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    panelTitle: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '900',
    },
    panelPrice: {
      color: colors.muted,
      fontSize: 13.5,
      fontWeight: '700',
      marginTop: 2,
    },
    panelDesc: {
      color: colors.muted,
      fontSize: 14.5,
      lineHeight: 21,
      fontWeight: '500',
      marginTop: 12,
    },
    panelNote: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: 10,
    },
    ownedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 2,
    },
    ownedText: {
      color: colors.ok,
      fontSize: 13.5,
      fontWeight: '800',
    },
    fieldLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      marginTop: 18,
      marginBottom: 8,
    },
    swatches: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    swatchHit: {
      width: 52,
      height: 52,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatch: {
      width: 42,
      height: 42,
      borderRadius: 21,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatchOn: {
      borderWidth: 3,
    },
    swatchDot: {
      width: 14,
      height: 14,
      borderRadius: 7,
    },
    swatchCheck: {
      position: 'absolute',
    },
    photoHint: {
      color: colors.faint,
      fontSize: 12.5,
      lineHeight: 18,
      fontWeight: '500',
      marginTop: -4,
    },
    photoRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: 20,
      rowGap: 26,
      alignItems: 'center',
      marginTop: 12,
    },
    photoThumbWrap: {
      width: 72,
      height: 72,
    },
    photoThumb: {
      width: 72,
      height: 72,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
    },
    // 48 px hit area; the visible dot sits on the top-right corner of the photo.
    photoRemove: {
      position: 'absolute',
      top: -24,
      right: -24,
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    photoRemoveDot: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.danger,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    photoAdd: {
      minHeight: 72,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface2,
    },
    photoAddText: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '700',
      flexShrink: 1,
    },
    errorText: {
      color: colors.danger,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
      marginTop: 10,
    },
    deckNav: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 12,
    },
    deckCount: {
      color: colors.muted,
      fontSize: 13,
      fontWeight: '700',
      textAlign: 'center',
      marginTop: 8,
      fontVariant: ['tabular-nums'],
    },
  });
