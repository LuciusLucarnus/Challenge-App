import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import { Button, Card, EmptyState, IconButton } from '@/components/ui';
import { clipFilmEntries, filmUpscaleInfo } from '@/lib/clips';
import { loc } from '@/lib/i18n';
import { ME } from '@/lib/players';
import {
  WRAPPED_PRICE_USD,
  filmTierDef,
  filmTierUnlocked,
  formatUsd,
  isFilmTier,
  wrappedUnlocked,
} from '@/lib/purchases';
import { useStore, useT } from '@/lib/store';
import { radius, ThemeColors, useColors, useThemedStyles } from '@/lib/theme';
import { wrappedAvailable } from '@/lib/wrapped';

/**
 * Paywall for the optional one-time extras: a sharper film tier or the
 * premium Wrapped of one challenge. There is no payment provider yet; the
 * buy button simulates the purchase and stores it locally. The page says so
 * in clear words, and free users always have a way back.
 */
export default function PaywallScreen() {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const params = useLocalSearchParams<{
    product?: string | string[];
    id?: string | string[];
    tier?: string | string[];
  }>();
  const product = (Array.isArray(params.product) ? params.product[0] : params.product) ?? '';
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const tierParam = Array.isArray(params.tier) ? params.tier[0] : params.tier;
  const { challenges, lang, purchases, buyFilmTier, buyWrapped } = useStore();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [bought, setBought] = useState(false);

  const challenge = challenges.find((c) => c.id === id);
  const tierDef =
    isFilmTier(tierParam) && filmTierDef(tierParam).priceUsd > 0 ? filmTierDef(tierParam) : null;
  const film = product === 'film' && tierDef !== null;
  // Wrapped Premium is only for sale where a Wrapped exists: running or finished.
  const wrapped = product === 'wrapped' && challenge !== undefined && wrappedAvailable(challenge);

  const goBack = (target?: 'film' | 'wrapped') => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (challenge && target) {
      router.replace(
        target === 'film'
          ? { pathname: '/film/[id]', params: { id: challenge.id } }
          : { pathname: '/wrapped/[id]', params: { id: challenge.id } },
      );
    } else {
      router.replace('/');
    }
  };

  if (!challenge || !(film || wrapped)) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 10, paddingHorizontal: 20 }]}>
        <View style={{ alignSelf: 'flex-start' }}>
          <IconButton
            icon="chevron-back"
            onPress={() => goBack()}
            accessibilityLabel={t('back')}
            testID="paywall-close"
          />
        </View>
        <Card style={{ marginTop: 24 }}>
          <EmptyState
            icon="lock-closed-outline"
            title={t('paywallUnavailableTitle')}
            text={t('paywallUnavailableText')}
          >
            <Button label={t('toHome')} icon="home-outline" onPress={() => router.replace('/')} />
          </EmptyState>
        </Card>
      </View>
    );
  }

  const testAll = purchases.testAll === true;
  const owned = film
    ? filmTierUnlocked(purchases, challenge.id, tierDef!.id)
    : wrappedUnlocked(purchases, challenge.id);
  const unlocked = owned || bought || testAll;
  const price = formatUsd(film ? tierDef!.priceUsd : WRAPPED_PRICE_USD, lang);
  const title = loc(challenge.title, lang);
  const headerTitle = film
    ? t('paywallFilmTitle', { tier: tierDef!.label })
    : t('paywallWrappedTitle');
  const bullets = film
    ? [
        t('paywallFilmBullet1', { tier: tierDef!.label }),
        t('paywallFilmBullet2'),
        t('paywallFilmBullet3'),
      ]
    : [
        t('paywallWrappedBullet1'),
        t('paywallWrappedBullet2'),
        t('paywallWrappedBullet3'),
        t('paywallWrappedBullet4'),
      ];
  const upscale = film ? filmUpscaleInfo(clipFilmEntries(challenge, ME), tierDef!.id) : null;
  const successText = film
    ? t('paywallSuccessFilm', { tier: tierDef!.label })
    : t('paywallSuccessWrapped');
  const ownedText = film
    ? t('paywallOwnedFilm', { tier: tierDef!.label })
    : t('paywallOwnedWrapped');
  const accent = film ? colors.me : colors.gold;
  const accentSoft = film ? colors.meSoft : colors.goldSoft;
  const accentBorder = film ? colors.meBorder : colors.goldBorder;

  const buy = () => {
    if (unlocked) return;
    if (film) buyFilmTier(challenge.id, tierDef!.id);
    else buyWrapped(challenge.id);
    setBought(true);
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
        <View style={styles.topBar}>
          <IconButton
            icon="close"
            onPress={() => goBack()}
            accessibilityLabel={t('close')}
            testID="paywall-close"
          />
        </View>

        <View style={styles.hero} testID="paywall-hero">
          <View style={[styles.heroGlow, { backgroundColor: accentSoft }]} pointerEvents="none" />
          <View style={[styles.heroIcon, { backgroundColor: accentSoft, borderColor: accentBorder }]}>
            <Ionicons name={film ? 'film-outline' : 'sparkles-outline'} size={30} color={accent} />
          </View>
          <View style={[styles.badge, { backgroundColor: accentSoft, borderColor: accentBorder }]}>
            <Text style={[styles.badgeText, { color: accent }]}>
              {t('paywallBadge').toUpperCase()}
            </Text>
          </View>
          <Text style={styles.heroTitle} testID="paywall-title">
            {headerTitle}
          </Text>
          <Text style={styles.heroSub}>{title}</Text>
          <View style={styles.priceRow}>
            <Text style={styles.price} maxScale={1.15} testID="paywall-price">
              {price}
            </Text>
            <Text style={styles.priceOnce}>{t('paywallPriceOnce')}</Text>
          </View>
        </View>

        <View style={styles.bullets}>
          {bullets.map((line) => (
            <View key={line} style={styles.bulletRow}>
              <Ionicons name="checkmark-circle" size={21} color={colors.ok} />
              <Text style={styles.bulletText}>{line}</Text>
            </View>
          ))}
        </View>

        {upscale && upscale.below > 0 && upscale.lowest !== null ? (
          <View style={styles.noteBox} testID="paywall-upscale">
            <Ionicons name="information-circle-outline" size={19} color={colors.gold} />
            <Text style={styles.noteText}>
              {t('filmExportUpscale', {
                tier: tierDef!.label,
                source: `${upscale.lowest}p`,
              })}
            </Text>
          </View>
        ) : null}

        <View style={styles.demoBox} testID="paywall-demo-note">
          <Ionicons name="information-circle-outline" size={19} color={colors.muted} />
          <Text style={styles.demoText}>{t('paywallDemoNote')}</Text>
        </View>

        {testAll && !bought ? (
          <View style={styles.ownedBox} testID="paywall-test-note">
            <Ionicons name="checkmark-circle" size={22} color={colors.ok} />
            <Text style={styles.ownedText}>{t('paywallTestAllNote')}</Text>
          </View>
        ) : null}

        {bought ? (
          <View style={styles.successBox} testID="paywall-success">
            <Ionicons name="checkmark-circle" size={26} color={colors.ok} />
            <Text style={styles.successTitle}>{t('paywallSuccessTitle')}</Text>
            <Text style={styles.successText}>{successText}</Text>
          </View>
        ) : owned && !testAll ? (
          <View style={styles.successBox} testID="paywall-owned">
            <Ionicons name="checkmark-circle" size={26} color={colors.ok} />
            <Text style={styles.successTitle}>{t('paywallOwnedTitle')}</Text>
            <Text style={styles.successText}>{ownedText}</Text>
          </View>
        ) : null}

        {unlocked ? (
          <Button
            label={film ? t('paywallBackFilm') : t('paywallBackWrapped')}
            icon={film ? 'film-outline' : 'sparkles-outline'}
            onPress={() => goBack(film ? 'film' : 'wrapped')}
            testID="paywall-back"
            style={{ marginTop: 16 }}
          />
        ) : (
          <>
            <Button
              label={t('paywallBuy', { price })}
              icon="lock-open-outline"
              onPress={buy}
              testID="paywall-buy"
              style={{ marginTop: 16 }}
            />
            <Button
              label={t('paywallNotNow')}
              variant="ghost"
              onPress={() => goBack()}
              testID="paywall-not-now"
              style={{ marginTop: 8 }}
            />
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
      marginBottom: 4,
    },
    hero: {
      backgroundColor: colors.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      alignItems: 'center',
      overflow: 'hidden',
    },
    heroGlow: {
      position: 'absolute',
      top: -90,
      alignSelf: 'center',
      width: 220,
      height: 220,
      borderRadius: 110,
    },
    heroIcon: {
      width: 64,
      height: 64,
      borderRadius: 20,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badge: {
      marginTop: 14,
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: radius.pill,
      borderWidth: 1,
    },
    badgeText: {
      fontSize: 10.5,
      fontWeight: '900',
      letterSpacing: 0.9,
    },
    heroTitle: {
      color: colors.text,
      fontSize: 25,
      fontWeight: '900',
      letterSpacing: -0.5,
      lineHeight: 31,
      textAlign: 'center',
      marginTop: 12,
    },
    heroSub: {
      color: colors.muted,
      fontSize: 14.5,
      fontWeight: '600',
      lineHeight: 20,
      textAlign: 'center',
      marginTop: 4,
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 8,
      marginTop: 14,
    },
    price: {
      color: colors.text,
      fontSize: 40,
      fontWeight: '900',
      letterSpacing: -1.2,
      lineHeight: 46,
      fontVariant: ['tabular-nums'],
    },
    priceOnce: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: '700',
    },
    bullets: {
      marginTop: 18,
      gap: 10,
    },
    bulletRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    bulletText: {
      flex: 1,
      color: colors.text,
      fontSize: 15,
      fontWeight: '600',
      lineHeight: 21,
    },
    noteBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 16,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.goldBorder,
    },
    noteText: {
      flex: 1,
      color: colors.text,
      fontSize: 13.5,
      lineHeight: 19.5,
      fontWeight: '600',
    },
    demoBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      marginTop: 16,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.surface2,
      borderWidth: 1,
      borderColor: colors.border,
    },
    demoText: {
      flex: 1,
      color: colors.muted,
      fontSize: 13.5,
      lineHeight: 19.5,
      fontWeight: '600',
    },
    ownedBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      marginTop: 14,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.okSoft,
      borderWidth: 1,
      borderColor: colors.okBorder,
    },
    ownedText: {
      flex: 1,
      color: colors.ok,
      fontSize: 14,
      fontWeight: '700',
      lineHeight: 20,
    },
    successBox: {
      alignItems: 'center',
      marginTop: 16,
      padding: 16,
      borderRadius: radius.lg,
      backgroundColor: colors.okSoft,
      borderWidth: 1,
      borderColor: colors.okBorder,
    },
    successTitle: {
      color: colors.ok,
      fontSize: 18,
      fontWeight: '900',
      marginTop: 6,
    },
    successText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '600',
      lineHeight: 20,
      textAlign: 'center',
      marginTop: 4,
    },
  });
