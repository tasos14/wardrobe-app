import * as Location from 'expo-location';

const position = {
  coords: { latitude: 37.98381, longitude: 23.72754 },
  timestamp: 0,
} as Location.LocationObject;

const permission = (granted: boolean, canAskAgain = true) =>
  ({ granted, canAskAgain }) as Location.LocationPermissionResponse;

export const fakeLocation = () => {
  const state = { granted: false, answer: true, canAskAgain: true };
  const request = jest.mocked(Location.requestForegroundPermissionsAsync);
  const current = jest.mocked(Location.getCurrentPositionAsync);

  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockReset()
    .mockImplementation(async () => permission(state.granted, state.canAskAgain));
  request.mockReset().mockImplementation(async () => {
    state.granted = state.answer;
    return permission(state.granted, state.canAskAgain);
  });
  jest.mocked(Location.getLastKnownPositionAsync).mockReset().mockResolvedValue(null);
  current.mockReset().mockResolvedValue(position);

  return { state, request, current };
};
