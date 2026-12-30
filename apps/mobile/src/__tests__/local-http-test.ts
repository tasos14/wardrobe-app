import { allowLocalHttp, wantsLocalHttp } from '../../plugins/withLocalHttp';

const emptyManifest = () => ({
  manifest: {
    $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
    application: [{ $: { 'android:name': '.MainApplication' } }],
  },
});

it('lets an end-to-end build reach the local backend over HTTP', () => {
  const manifest = allowLocalHttp(emptyManifest());

  expect(manifest.manifest.application?.[0]?.$).toHaveProperty(
    'android:usesCleartextTraffic',
    'true',
  );
});

it('applies only when the build asks for it', () => {
  expect(wantsLocalHttp({})).toBe(false);
  expect(wantsLocalHttp({ WARDROBE_LOCAL_HTTP: 'false' })).toBe(false);
  expect(wantsLocalHttp({ WARDROBE_LOCAL_HTTP: 'true' })).toBe(true);
});
