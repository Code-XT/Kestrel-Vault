import { useLayoutEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeInDown } from 'react-native-reanimated';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { categoryDef, photosHidden } from '@/domain/categories';
import { formatDate, relativeDay } from '@/domain/dates';
import { useVault } from '@/store/vaultStore';
import { confirmEdit } from '@/store/sessionStore';
import { useReveal } from '@/hooks/useReveal';
import { CardFace } from '@/components/CardFace';
import { FlipCard } from '@/components/FlipCard';
import { PocketLip } from '@/components/Wallet';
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
import { radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Detail'>;

/** The item rises from behind the pocket's lip, fully opaque, like a card being drawn. */
const PULL_OUT = FadeInDown.springify()
  .damping(19)
  .stiffness(170)
  .withInitialValues({ opacity: 1, transform: [{ translateY: 150 }] });

export default function DetailScreen({ route, navigation }: Props) {
  const { colors, type } = useTheme();
  const styles = useStyles();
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
  const photos = photoCard
    ? []
    : ([
        item.images.front && { id: item.images.front, label: def.shape === 'ticket' ? 'Pass' : 'Front' },
        item.images.back && { id: item.images.back, label: 'Back' },
      ].filter(Boolean) as { id: string; label: string }[]);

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
    <SafeAreaView style={styles.wallet} edges={['top']}>
      <StatusBar style="light" />
      <Header
        onAccent
        onBack={navigation.goBack}
        right={
          <>
            <IconButton
              icon="star"
              tone={item.favorite ? 'onAccentActive' : 'onAccent'}
              label={item.favorite ? 'Remove star' : 'Star'}
              onPress={() => toggleFavorite(item.id)}
            />
            <IconButton icon="edit-2" tone="onAccent" label="Edit" onPress={editItem} />
          </>
        }
      />
      <ScrollView style={styles.container} contentContainerStyle={styles.scroll} bounces={false}>
        {/* ---------- the item itself, just pulled out of its pocket */}
        <View style={styles.hero}>
          <Animated.View entering={PULL_OUT} style={styles.heroItem}>
            {def.shape === 'card' ? (
              photoCard ? (
                <FlipCard
                  front={photoCard}
                  back={item.images.back}
                  portrait={item.orientation === 'portrait'}
                  hidden={hidePhotos && !face.revealed}
                  onAccent
                  backFallback={<CardFace item={item} summary={summary} revealed={face.revealed} />}
                />
              ) : (
                <CardFace item={item} summary={summary} revealed={face.revealed} />
              )
            ) : def.shape === 'ticket' ? (
              <TicketView item={item} summary={summary} showBarcode={false} />
            ) : (
              <View style={styles.sheet}>
                <CategoryTile icon={def.icon} color={item.color ?? def.color} size={48} />
                <Text style={type.display}>{item.title}</Text>
                <Text style={type.small}>{item.subtitle ?? def.label}</Text>
              </View>
            )}
            {/* Only when the item's photos are sensitive; masked values have their own toggle per row. */}
            {def.shape === 'card' && hidePhotos && (photoCard || hasSensitive) && (
              <Button
                variant="ghostInverse"
                icon={face.revealed ? 'eye-off' : 'eye'}
                label={
                  face.revealed ? (photoCard ? 'Hide card' : 'Hide number') : photoCard ? 'Show card' : 'Show number'
                }
                onPress={face.toggle}
              />
            )}
          </Animated.View>
          <PocketLip />
        </View>

        <View style={styles.body}>
          {/* Drawn cards and tickets already say what they are; a photo doesn't. */}
          {(photoCard || (def.shape !== 'plain' && item.subtitle)) && (
            <View style={styles.titleBlock}>
              {photoCard && (
                <Text style={type.display} accessibilityRole="header">
                  {item.title}
                </Text>
              )}
              {item.subtitle ? <Text style={type.body}>{item.subtitle}</Text> : null}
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
                  : `Expires ${relativeDay(summary.expiresAt).toLowerCase()}, on ${formatDate(summary.expiresAt, { year: true })}.`}
              </Text>
            </View>
          )}

          {/* ---------- barcode */}
          {item.barcode?.value && (
            <Section title={BARCODE_FORMAT_LABEL[item.barcode.format]}>
              <View style={styles.barcodeBox}>
                <BarcodeView barcode={item.barcode} size={170} />
                <Button
                  label="Show code full screen"
                  icon="maximize"
                  onPress={() => navigation.navigate('Present', { id: item.id })}
                />
              </View>
            </Section>
          )}

          {/* ---------- fields */}
          {item.fields.length > 0 && (
            <Section
              title="Details"
              footer={
                hasSensitive
                  ? 'Locked values are masked. Long-press any value to copy; secrets clear from the clipboard automatically.'
                  : 'Tap a value to copy it.'
              }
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
            {item.updatedAt !== item.createdAt
              ? `, edited ${formatDate(new Date(item.updatedAt), { year: true })}`
              : ''}
          </Text>

          <Button
            label="Delete item"
            icon="trash-2"
            variant="danger"
            onPress={confirmDelete}
            style={{ marginTop: space.lg }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors, type }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    wallet: { flex: 1, backgroundColor: colors.accent },
    scroll: { paddingBottom: space.xxxl },
    hero: { backgroundColor: colors.accent, overflow: 'hidden' },
    heroItem: { paddingHorizontal: space.xl, paddingTop: space.md, marginBottom: -space.sm, gap: space.sm },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radii.lg,
      borderTopRightRadius: radii.lg,
      padding: space.xl,
      paddingBottom: space.xxxl,
      marginBottom: -space.xl,
      gap: space.sm,
    },
    body: { paddingHorizontal: space.xl, backgroundColor: colors.bg, marginTop: -1 },
    titleBlock: { gap: 2 },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      borderRadius: radii.md,
      padding: space.md,
      marginTop: space.lg,
    },
    bannerWarn: { backgroundColor: colors.warningSoft },
    bannerDanger: { backgroundColor: colors.dangerSoft },
    barcodeBox: { padding: space.lg, gap: space.lg, alignItems: 'stretch' },
    photos: { flexDirection: 'row', gap: space.md, padding: space.lg },
    notes: { padding: space.lg, lineHeight: 22 },
    meta: { ...type.caption, textAlign: 'center', marginTop: space.xl },
  }),
);
