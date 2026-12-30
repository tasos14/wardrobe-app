import type { Item } from '@wardrobe/shared';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { ItemPhoto } from '../../../components/ItemPhoto';
import { LoadedItem } from '../../../components/LoadedItem';
import { t } from '../../../i18n';
import { detailsOf } from '../../../items/details';
import { useProfile } from '../../../profile/queries';
import { spacing, useThemeColors } from '../../../theme';

function Details({ item }: { item: Item }) {
  const colors = useThemeColors();
  const currency = useProfile().data?.currency;
  const edit = () => router.push({ pathname: '/items/[id]/edit', params: { id: item.id } });

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <ItemPhoto item={item} label={t('currentPhoto')} style={styles.photo} />
      {detailsOf(item, currency).map(([label, value]) => (
        <View key={label} accessible accessibilityLabel={`${t(label)}: ${value}`}>
          <Text style={{ color: colors.mutedText }}>{t(label)}</Text>
          <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
        </View>
      ))}
      {!item.deletedAt && <Button label={t('editItem')} onPress={edit} />}
    </ScrollView>
  );
}

export default function ItemScreen() {
  return <LoadedItem>{(item) => <Details item={item} />}</LoadedItem>;
}

const styles = StyleSheet.create({
  content: { gap: spacing.medium, padding: spacing.medium },
  photo: { width: '75%', height: undefined, aspectRatio: 3 / 4, alignSelf: 'center' },
  value: { fontSize: 16 },
});
