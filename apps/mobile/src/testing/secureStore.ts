import * as SecureStore from 'expo-secure-store';

export const secureValues = (SecureStore as unknown as { values: Map<string, string> }).values;
