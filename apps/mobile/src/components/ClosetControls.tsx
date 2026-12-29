import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { describeFilters, filterGroups } from '../items/filters';
import type { useClosetFilters } from '../items/useClosetFilters';
import { spacing } from '../theme';
import { Button } from './Button';
import { ChoiceGroup } from './ChoiceGroup';
import { Body } from './Text';
import { TextField } from './TextField';

export function ClosetControls({ filters }: { filters: ReturnType<typeof useClosetFilters> }) {
  const [open, setOpen] = useState(false);
  const described = describeFilters(filters.active);

  return (
    <View style={styles.controls}>
      <TextField
        label={t('searchLabel')}
        value={filters.search}
        onChangeText={filters.setSearch}
        maxLength={100}
        returnKeyType="search"
      />
      <Button variant="link" label={t('filters')} expanded={open} onPress={() => setOpen(!open)} />
      {open && (
        <ScrollView style={styles.panel} contentContainerStyle={styles.groups} nestedScrollEnabled>
          {filterGroups
            .filter(({ name }) => !(name in filters.fixed))
            .map(({ name, label, values, nameOf }) => {
              const chosen = filters.choices[name];
              return (
                <ChoiceGroup
                  key={name}
                  label={t(label)}
                  values={values}
                  selected={chosen ? [chosen] : []}
                  nameOf={nameOf}
                  onPress={(value) => filters.toggle(name, value)}
                />
              );
            })}
        </ScrollView>
      )}
      {described.length > 0 && (
        <>
          <Body accessibilityLiveRegion="polite">
            {t('showing', { filters: described.join(', ') })}
          </Body>
          <Button variant="link" label={t('clearAll')} onPress={filters.clear} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: spacing.small, padding: spacing.small, flexShrink: 1 },
  panel: { flexShrink: 1, maxHeight: 320 },
  groups: { gap: spacing.medium },
});
