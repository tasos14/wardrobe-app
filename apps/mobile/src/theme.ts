import { useColorScheme } from 'react-native';

export const lightColors = {
  background: '#ffffff',
  surface: '#f3f1ee',
  text: '#1c1b1a',
  mutedText: '#57534e',
  border: '#8a837b',
  primary: '#1f5f8b',
  onPrimary: '#ffffff',
  danger: '#a4262c',
};

export type Colors = typeof lightColors;

export const darkColors: Colors = {
  background: '#121212',
  surface: '#1f1e1d',
  text: '#f2f0ed',
  mutedText: '#bdb7b0',
  border: '#8a837b',
  primary: '#8cc7ee',
  onPrimary: '#06283d',
  danger: '#ffb4ab',
};

export const spacing = { small: 8, medium: 16, large: 24 };

export const minimumTouchSize = 48;

export const useThemeColors = () => (useColorScheme() === 'dark' ? darkColors : lightColors);
