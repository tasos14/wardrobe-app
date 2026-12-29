import { declareMlKitModels } from '../../plugins/withMlKitModels';

it('declares both ML Kit models and overrides the development launcher value', () => {
  const manifest = declareMlKitModels({
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      application: [{ $: { 'android:name': '.MainApplication' } }],
    },
  });

  expect(manifest.manifest.$).toHaveProperty('xmlns:tools');
  expect(manifest.manifest.application?.[0]?.['meta-data']).toEqual([
    {
      $: {
        'android:name': 'com.google.mlkit.vision.DEPENDENCIES',
        'android:value': 'barcode_ui,subject_segment',
        'tools:replace': 'android:value',
      },
    },
  ]);
});
