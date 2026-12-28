import { useLayoutEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { categoryDef, photosHidden } from '@/domain/categories';
import { formatDate, relativeDay } from '@/domain/dates';
import { useVault } from '@/store/vaultStore';
import { confirmEdit } from '@/store/sessionStore';
import { useReveal } from '@/hooks/useReveal';
import { CardFace } from '@/components/CardFace';
import { FlipCard } from '@/components/FlipCard';
import { TicketView } from '@/components/TicketView';
import { FieldRow } from '@/components/FieldRow';
import { SecurePhoto } from '@/components/SecurePhoto';
import { BarcodeView, BARCODE_FORMAT_LABEL } from '@/components/BarcodeView';
import { Header } from '@/components/ui/Header';
import { Section } from '@/components/ui/Section';
import { Button } from '@/components/ui/Button';
import { CategoryTile, IconButton } from '@/components/ui/primitives';
import { toast } from '@/components/ui/Toast';
import { confirm } from '@/components/ui/Dialog';
import { colors, radii, space, type } from '@/theme/theme';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Detail'>;

export default function DetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const item = useVault((s) => s.items[id]);
  const summary = useVault((s) => s.summaries[id]);
  const toggleFavorite = useVault((s) => s.toggleFavorite);
  const remove = useVault((s) => s.remove);
  const face = useReveal('Show card details');

  // Item deleted (or vault locked) underneath us.
  useLayoutEffect(() => {
    if (!item && navigation.canGoBack()) navigation.goBack();
  }, [item, navigation]);
  if (!item || !summary) return <View style={styles.container} />;

  const def = categoryDef(item.category);
  const hasSensitive = item.fields.some((f) => f.sensitive && f.value.trim() !== '');
  // Cards with a front photo are shown as the real card (see FlipCard), so their
  // photos don't repeat further down.
  const photoCard = def.shape === 'card' ? item.images.front : undefined;
  const hidePhotos = photosHidden(item);
  const photos = photoCard ? [] : [
    item.images.front && { id: item.images.front, label: def.shape === 'ticket' ? 'Pass' : 'Front' },
    item.images.back && { id: item.images.back, label: 'Back' },
  ].filter(Boolean) as { id: string; label: string }[];

  const editItem = async () => {
    if (await confirmEdit(item)) navigation.navigate('Editor', { id: item.id });
  };

  const confirmDelete = async () => {
    const ok = await confirm({
      title: 'Delete item?',
      message: `“${item.title}” and its photos will be permanently removed from this device.`,
      confirmLabel: 'Delete',
      destructive: true,
      icon: 'trash-2',
    });
    if (!ok) return;
    navigation.goBack();
    await remove(item.id);
    toast('Deleted', 'trash-2');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Header
        onBack={navigation.goBack}
        right={
          <>
            <IconButton
              icon="star"
              tone={item.favorite ? 'accent' : 'default'}
              label={item.favorite ? 'Remove star' : 'Star'}
              onPress={() => toggleFavorite(item.id)}
            />
            <IconButton icon="edit-2" label="Edit" onPress={editItem} />
          </>
        }
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* ---------- hero */}
        {def.shape === 'card' ? (
          <View style={{ gap: space.md, alignItems: item.orientation === 'portrait' ? 'center' : 'stretch' }}>
            {photoCard ? (
              <FlipCard
                front={photoCard}
                back={item.images.back}
                portrait={item.orientation === 'portrait'}
                hidden={hidePhotos && !face.revealed}
                backFallback={<CardFace item={item} summary={summary} revealed={face.revealed} />}
              />
            ) : (
              <CardFace item={item} summary={summary} revealed={face.revealed} />
            )}
            {/* Only when the item's photos are sensitive; masked values have their own toggle per row. */}
            {hidePhotos && (photoCard || hasSensitive) && (
              <Button
                variant="ghost"
                icon={face.revealed ? 'eye-off' : 'eye'}
                label={face.revealed ? (photoCard ? 'Hide card' : 'Hide number') : photoCard ? 'Show card' : 'Show number'}
                onPress={face.toggle}
              />
            )}
          </View>
        ) : def.shape === 'ticket' ? (
          <TicketView item={item} summary={summary} showBarcode={false} />
        ) : (
          <View style={styles.plainHero}>
            <CategoryTile icon={def.icon} color={item.color ?? def.color} size={56} />
            <View style={{ flex: 1 }}>
              <Text style={type.title}>{item.title}</Text>
              <Text style={type.small}>{def.label}</Text>
            </View>
          </View>
        )}

        {def.shape !== 'plain' && (
          <View style={styles.titleBlock}>
            <Text style={type.title}>{item.title}</Text>
            {item.subtitle ? <Text style={type.small}>{item.subtitle}</Text> : null}
          </View>
        )}

        {/* ---------- status */}
        {summary.expiry && summary.expiry !== 'valid' && summary.expiresAt && (
          <View style={[styles.banner, summary.expiry === 'expired' ? styles.bannerDanger : styles.bannerWarn]}>
            <Feather
              name="alert-circle"
              size={16}
              color={summary.expiry === 'expired' ? colors.danger : colors.warning}
            />
            <Text style={[type.small, { color: colors.text, flex: 1 }]}>
              {summary.expiry === 'expired'
                ? `Expired ${relativeDay(summary.expiresAt).toLowerCase()} (${formatDate(summary.expiresAt, { year: true })}).`
                : `Expires ${relativeDay(summary.expiresAt).toLowerCase()} — ${formatDate(summary.expiresAt, { year: true })}.`}
            </Text>
          </View>
        )}

        {/* ---------- barcode */}
        {item.barcode?.value && (
          <Section title={BARCODE_FORMAT_LABEL[item.barcode.format]}>
            <View style={styles.barcodeBox}>
              <BarcodeView barcode={item.barcode} size={170} />
              <Button
                label="Present full screen"
                icon="maximize"
                variant="secondary"
                onPress={() => navigation.navigate('Present', { id: item.id })}
              />
            </View>
          </Section>
        )}

        {/* ---------- fields */}
        {item.fields.length > 0 && (
          <Section
            title="Details"
            footer={hasSensitive ? 'Locked values are masked. Long-press any value to copy; secrets clear from the clipboard automatically.' : 'Tap a value to copy it.'}
          >
            {item.fields.map((f) => (
              <FieldRow key={f.id} field={f} />
            ))}
          </Section>
        )}

        {/* ---------- photos */}
        {photos.length > 0 && (
          <Section title="Photos">
            <View style={styles.photos}>
              {photos.map((p) => (
                <SecurePhoto
                  key={p.id}
                  id={p.id}
                  label={p.label}
                  sensitive={hidePhotos}
                  portrait={def.shape === 'card' && item.orientation === 'portrait'}
                />
              ))}
              {photos.length === 1 && <View style={{ flex: 1 }} />}
            </View>
          </Section>
        )}

        {/* ---------- notes */}
        {item.notes ? (
          <Section title="Notes">
            <Text style={[type.body, styles.notes]} selectable>
              {item.notes}
            </Text>
          </Section>
        ) : null}

        <Text style={styles.meta}>
          Added {formatDate(new Date(item.createdAt), { year: true })}
          {item.updatedAt !== item.createdAt ? ` · Edited ${formatDate(new Date(item.updatedAt), { year: true })}` : ''}
        </Text>

        <Button label="Delete item" icon="trash-2" variant="danger" onPress={confirmDelete} style={{ marginTop: space.lg }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.xl, paddingTop: space.sm, paddingBottom: space.xxxl },
  plainHero: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  titleBlock: { marginTop: space.xl, gap: 2 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radii.md, padding: space.md, marginTop: space.lg },
  bannerWarn: { backgroundColor: colors.warningSoft },
  bannerDanger: { backgroundColor: colors.dangerSoft },
  barcodeBox: { padding: space.lg, gap: space.lg, alignItems: 'stretch' },
  photos: { flexDirection: 'row', gap: space.md, padding: space.lg },
  notes: { padding: space.lg, lineHeight: 22 },
  meta: { ...type.caption, textAlign: 'center', marginTop: space.xl },
});
