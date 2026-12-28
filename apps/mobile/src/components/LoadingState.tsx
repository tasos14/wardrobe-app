import { ActivityIndicator } from 'react-native';
import { t } from '../i18n';
import { useThemeColors } from '../theme';
import { StateView } from './StateView';

export function LoadingState() {
  const colors = useThemeColors();

  return (
    <StateView>
      <ActivityIndicator accessibilityLabel={t('loading')} size="large" color={colors.primary} />
    </StateView>
  );
}
