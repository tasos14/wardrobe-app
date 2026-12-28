import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { t, type TranslationKey } from '../../i18n';
import { minimumTouchSize, useThemeColors } from '../../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const tabs: { name: string; title: TranslationKey; icon: IconName }[] = [
  { name: 'index', title: 'tabToday', icon: 'today-outline' },
  { name: 'closet', title: 'tabCloset', icon: 'shirt-outline' },
  { name: 'outfits', title: 'tabOutfits', icon: 'layers-outline' },
  { name: 'insights', title: 'tabInsights', icon: 'stats-chart-outline' },
];

function SettingsButton() {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('settings')}
      onPress={() => router.push('/settings')}
      style={styles.settings}
    >
      <Ionicons name="settings-outline" size={24} color={colors.text} />
    </Pressable>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerRight: () => <SettingsButton /> }}>
      {tabs.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: t(title),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  settings: {
    width: minimumTouchSize,
    height: minimumTouchSize,
    marginRight: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
