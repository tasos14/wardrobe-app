import { useQuery, useQueryClient } from '@tanstack/react-query';
import { occasionSchema, type Occasion } from '@wardrobe/shared';
import { File, Paths } from 'expo-file-system';

const queryKey = ['occasion'];
const firstOccasion: Occasion = 'casual';

export const occasionFile = () => new File(Paths.document, 'last-occasion.txt');

const readOccasion = async () => {
  const file = occasionFile();
  if (!file.exists) return firstOccasion;
  return occasionSchema.catch(firstOccasion).parse(await file.text());
};

export const useLastOccasion = () => {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey,
    queryFn: () => readOccasion().catch(() => firstOccasion),
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
  });

  const choose = (occasion: Occasion) => {
    client.setQueryData(queryKey, occasion);
    occasionFile().writeSync(occasion);
  };

  return { occasion: data, choose };
};
