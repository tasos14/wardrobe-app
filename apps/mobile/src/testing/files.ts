import * as FileSystem from 'expo-file-system';

export const storedFiles = (FileSystem as unknown as { files: Map<string, string> }).files;
