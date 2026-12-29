import { useEffect, useState } from 'react';
import { filtersOf, toggled, type ChoiceName, type Choices } from './filters';

const searchDelayMs = 300;

const useSettledSearch = (search: string) => {
  const [settled, setSettled] = useState(search);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(search), search ? searchDelayMs : 0);
    return () => clearTimeout(timer);
  }, [search]);

  return search ? settled : '';
};

export const useClosetFilters = (fixed: Choices = {}) => {
  const [search, setSearch] = useState('');
  const [choices, setChoices] = useState<Choices>({});
  const settled = useSettledSearch(search);
  const active = filtersOf(search, choices);

  return {
    search,
    setSearch,
    choices,
    fixed,
    toggle: (name: ChoiceName, value: string) =>
      setChoices((current) => toggled(current, name, value)),
    clear: () => {
      setSearch('');
      setChoices({});
    },
    active,
    applied: { ...filtersOf(settled, choices), ...fixed },
  };
};
