import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/text';
import { useFontScale } from '@/lib/fontScale';
import { useT } from '@/lib/store';
import { useColors } from '@/lib/theme';

export default function TabsLayout() {
  const colors = useColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  const scale = useFontScale();
  // The label uses the scaled font, so the bar grows with the system font size.
  const labelScale = Math.min(scale, 1.4);
  const labelLine = Math.ceil(14 * labelScale);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.me,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 60 + labelLine + insets.bottom,
          paddingTop: 8,
          paddingBottom: 6 + insets.bottom,
        },
        tabBarLabel: ({ color, children, focused }) => (
          <Text
            style={{
              color: color as string,
              fontSize: 11,
              fontWeight: focused ? '800' : '700',
              lineHeight: 14,
              marginTop: 2,
              textAlign: 'center',
            }}
            maxScale={1.4}
          >
            {children}
          </Text>
        ),
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabHome'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={23} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="challenges"
        options={{
          title: t('tabChallenges'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'trophy' : 'trophy-outline'} size={23} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="feed"
        options={{
          title: t('tabFeed'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'pulse' : 'pulse-outline'} size={23} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabProfile'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={23} color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}
