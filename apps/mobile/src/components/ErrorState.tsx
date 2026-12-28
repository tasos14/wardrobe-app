import { t } from '../i18n';
import { Button } from './Button';
import { StateView } from './StateView';
import { ErrorMessage } from './Text';

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <StateView>
      <ErrorMessage message={message} />
      {onRetry && <Button label={t('retry')} onPress={onRetry} />}
    </StateView>
  );
}
