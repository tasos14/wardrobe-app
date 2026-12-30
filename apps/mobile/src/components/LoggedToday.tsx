import { t } from '../i18n';
import { Button } from './Button';
import { Body } from './Text';

interface LoggedTodayProps {
  undoLabel: string;
  disabled: boolean;
  onUndo: () => void;
}

export function LoggedToday({ undoLabel, disabled, onUndo }: LoggedTodayProps) {
  return (
    <>
      <Body accessibilityLiveRegion="polite">{t('loggedToday')}</Body>
      <Button
        variant="link"
        label={t('undo')}
        accessibilityLabel={undoLabel}
        disabled={disabled}
        onPress={onUndo}
      />
    </>
  );
}
