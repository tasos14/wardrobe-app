import { Button } from './Button';
import { StateView } from './StateView';
import { Body, Title } from './Text';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: { label: string; onPress: () => void };
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <StateView>
      <Title>{title}</Title>
      <Body>{description}</Body>
      {action && <Button {...action} />}
    </StateView>
  );
}
