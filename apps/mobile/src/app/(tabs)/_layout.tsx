import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { t, type TranslationKey } from '../../i18n';
import { minimumTouchSize, useThemeColors } from '../../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface HeaderButtonProps {
  label: string;
  icon: IconName;
  onPress: () => void;
}

const tabs: { name: string; title: TranslationKey; icon: IconName }[] = [
  { name: 'index', title: 'tabToday', icon: 'today-outline' },
  { name: 'closet', title: 'tabCloset', icon: 'shirt-outline' },
  { name: 'outfits', title: 'tabOutfits', icon: 'layers-outline' },
  { name: 'insights', title: 'tabInsights', icon: 'stats-chart-outline' },
];

function HeaderButton({ label, icon, onPress }: HeaderButtonProps) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.button}
    >
      <Ionicons name={icon} size={24} color={colors.text} />
    </Pressable>
  );
}

function HeaderButtons() {
  return (
    <View style={styles.buttons}>
      <HeaderButton
        label={t('history')}
        icon="time-outline"
        onPress={() => router.push('/history')}
      />
      <HeaderButton
        label={t('settings')}
        icon="settings-outline"
        onPress={() => router.push('/settings')}
      />
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerRight: () => <HeaderButtons /> }}>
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
  buttons: { flexDirection: 'row', marginRight: 4 },
  button: {
    width: minimumTouchSize,
    height: minimumTouchSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
