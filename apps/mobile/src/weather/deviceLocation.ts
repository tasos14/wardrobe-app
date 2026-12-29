import { roundCoordinate } from '@wardrobe/shared';
import * as Location from 'expo-location';

const recentEnoughMs = 60 * 60 * 1000;
const searchTimeoutMs = 15_000;

export class LocationDenied extends Error {}

const withTimeout = <Value>(promise: Promise<Value>) =>
  new Promise<Value>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No position')), searchTimeoutMs);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });

const position = async () =>
  (await Location.getLastKnownPositionAsync({ maxAge: recentEnoughMs })) ??
  withTimeout(
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Low,
      mayShowUserSettingsDialog: false,
    }),
  );

export const roundedDeviceLocation = async () => {
  const { granted } = await Location.getForegroundPermissionsAsync();
  if (!granted) throw new LocationDenied();
  const { coords } = await position();
  return { lat: roundCoordinate(coords.latitude), lon: roundCoordinate(coords.longitude) };
};
