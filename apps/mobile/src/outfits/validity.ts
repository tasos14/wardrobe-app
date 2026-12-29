import { outfitProblems } from '@wardrobe/shared';
import { t } from '../i18n';

export const explainOutfit = (pieces: Parameters<typeof outfitProblems>[0]) =>
  outfitProblems(pieces).map((problem) => t(`outfitProblem.${problem}`));
