import { render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { darkColors, lightColors } from '../theme';

afterEach(() => jest.restoreAllMocks());

const useScheme = (scheme: 'light' | 'dark') =>
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);

describe.each([
  ['light', lightColors],
  ['dark', darkColors],
] as const)('shared state components in %s mode', (scheme, colors) => {
  it('use the theme colours', async () => {
    useScheme(scheme);

    await render(<EmptyState title="Nothing here" description="Add something." />);

    expect(screen.getByRole('header', { name: 'Nothing here' })).toHaveStyle({
      color: colors.text,
    });
  });
});

describe('shared state components', () => {
  it('label the loading indicator', async () => {
    await render(<LoadingState />);

    expect(screen.getByLabelText('Loading…')).toBeTruthy();
  });

  it('announce errors and only offer a retry when one is possible', async () => {
    await render(<ErrorState message="It broke" />);

    expect(screen.getByRole('alert')).toHaveTextContent('It broke');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
