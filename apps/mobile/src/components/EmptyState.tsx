import { StateView } from './StateView';
import { Body, Title } from './Text';

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <StateView>
      <Title>{title}</Title>
      <Body>{description}</Body>
    </StateView>
  );
}
