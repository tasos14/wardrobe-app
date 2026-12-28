import * as SecureStore from 'expo-secure-store';

const charactersPerEntry = 500;

const chunkKey = (key: string, generation: string, index: number) =>
  `${key}.${generation}.${index}`;

const readManifest = async (key: string) => {
  const manifest = await SecureStore.getItemAsync(key);
  if (!manifest) return null;
  const [generation = '', count = '0'] = manifest.split(':');
  return { generation, count: Number(count) };
};

const chunkKeys = (key: string, { generation, count }: { generation: string; count: number }) =>
  Array.from({ length: count }, (_, index) => chunkKey(key, generation, index));

const split = (value: string) => {
  const characters = Array.from(value);
  const count = Math.ceil(characters.length / charactersPerEntry);
  return Array.from({ length: count }, (_, index) =>
    characters.slice(index * charactersPerEntry, (index + 1) * charactersPerEntry).join(''),
  );
};

const deleteChunks = async (key: string, manifest: Awaited<ReturnType<typeof readManifest>>) => {
  if (!manifest) return;
  await Promise.all(chunkKeys(key, manifest).map((name) => SecureStore.deleteItemAsync(name)));
};

export const secureStorage = {
  async getItem(key: string) {
    const manifest = await readManifest(key);
    if (!manifest) return null;
    const chunks = await Promise.all(
      chunkKeys(key, manifest).map((name) => SecureStore.getItemAsync(name)),
    );
    return chunks.includes(null) ? null : chunks.join('');
  },

  async setItem(key: string, value: string) {
    const previous = await readManifest(key);
    const generation = previous?.generation === 'a' ? 'b' : 'a';
    const chunks = split(value);
    await Promise.all(
      chunks.map((chunk, index) =>
        SecureStore.setItemAsync(chunkKey(key, generation, index), chunk),
      ),
    );
    await SecureStore.setItemAsync(key, `${generation}:${chunks.length}`);
    await deleteChunks(key, previous);
  },

  async removeItem(key: string) {
    const manifest = await readManifest(key);
    await SecureStore.deleteItemAsync(key);
    await deleteChunks(key, manifest);
  },
};
