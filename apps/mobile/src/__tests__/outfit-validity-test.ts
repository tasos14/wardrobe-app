import { explainOutfit } from '../outfits/validity';

const top = { id: '1', category: 'top' } as const;
const bottom = { id: '2', category: 'bottom' } as const;
const shoes = { id: '3', category: 'shoes' } as const;

describe('explaining outfit validity', () => {
  it('has nothing to explain for a valid outfit', () => {
    expect(explainOutfit([top, bottom, shoes])).toEqual([]);
  });

  it('explains every rule that is broken', () => {
    expect(explainOutfit([top, top])).toEqual([
      'Each item can be used only once.',
      'Choose one top and one bottom, or one one-piece.',
      'Choose exactly one pair of shoes.',
    ]);
  });
});
