import * as ImagePicker from 'expo-image-picker';

export type PhotoSource = 'camera' | 'library';

const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };

const launch = async (source: PhotoSource) => {
  if (source === 'library') return ImagePicker.launchImageLibraryAsync(options);
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  return granted ? ImagePicker.launchCameraAsync(options) : 'denied';
};

export const pickPhoto = async (source: PhotoSource) => {
  const result = await launch(source);
  if (result === 'denied') return 'denied';
  return result.assets?.[0]?.uri ?? null;
};
