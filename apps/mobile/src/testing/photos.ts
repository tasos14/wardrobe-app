import { pngBase64, type Rgba } from './png';

const red: Rgba = [200, 30, 40, 255];
const green: Rgba = [40, 150, 60, 255];

export const manipulatorModule = () => ({
  ImageManipulator: {
    manipulate: (uri: string) => {
      const context = {
        resize: () => context,
        renderAsync: async () => ({
          saveAsync: async ({ format }: { format: string }) => ({
            uri: `${uri.replace(/\.\w+$/, '')}-small.${format}`,
            base64: pngBase64(4, 4, () => (uri.includes('cutout') ? green : red)),
          }),
        }),
      };
      return context;
    },
  },
  SaveFormat: { JPEG: 'jpeg', WEBP: 'webp', PNG: 'png' },
});
