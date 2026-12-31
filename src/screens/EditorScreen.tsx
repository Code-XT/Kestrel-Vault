import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import DocumentScanner, { ScanDocumentResponseStatus } from 'react-native-document-scanner-plugin';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { categoryDef, CATEGORY_LIST, photosHidden } from '@/domain/categories';
import { CUSTOM_FIELD_KINDS, KINDS, matchTemplates, newCustomField, seedFields } from '@/domain/fields';
import { summarize } from '@/domain/summary';
import type { BarcodeFormat, Category, DraftItem, FieldKind, Orientation, VaultField, VaultItem } from '@/domain/types';
import { recogniseCard } from '@/services/ocr';
import { VaultLockedError } from '@/services/crypto';
import { deleteFileQuietly, deleteImage, normaliseImage, sealImageFile } from '@/services/images';
import { useImage } from '@/hooks/useImage';
import { useSession } from '@/store/sessionStore';
import { useVault } from '@/store/vaultStore';
import { CardFace } from '@/components/CardFace';
import { FlipCard } from '@/components/FlipCard';
import { PocketLip } from '@/components/Wallet';
import { TicketView } from '@/components/TicketView';
import { FieldEditor, validateField } from '@/components/FieldEditor';
import { FieldList } from '@/components/FieldList';
import { ScannerModal } from '@/components/ScannerModal';
import { BARCODE_FORMAT_LABEL, BarcodeView, canRender } from '@/components/BarcodeView';
import { Header } from '@/components/ui/Header';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { Sheet } from '@/components/ui/Sheet';
import { Chip, IconButton, Segmented } from '@/components/ui/primitives';
import { Tap } from '@/components/ui/Tap';
import { SwitchRow } from '@/components/ui/Section';
import { toast } from '@/components/ui/Toast';
import { confirm, notify } from '@/components/ui/Dialog';
import { SWATCHES } from '@/theme/palette';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Editor'>;

function draftFrom(item: VaultItem | undefined, category: Category): DraftItem {
  const def = categoryDef(item?.category ?? category);
  if (item) return { ...item, fields: seedFields(def, item.fields), images: { ...item.images } };
  return { category, title: '', color: def.color, fields: seedFields(def), images: {} };
}

/** ISO/IEC 7810 ID-1, the size of bank cards and most ID cards. */
const CARD_ASPECT = 1.586;

export default function EditorScreen({ route, navigation }: Props) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const existing = useVault((s) => (route.params.id ? s.items[route.params.id] : undefined));
  const save = useVault((s) => s.save);
  const suspend = useSession((s) => s.withAutoLockSuspended);

  const [draft, setDraft] = useState<DraftItem>(() => draftFrom(existing, route.params.category ?? 'other'));
  const [saving, setSaving] = useState(false);
  const [busyPhoto, setBusyPhoto] = useState<'front' | 'back' | null>(null);
  const [scanning, setScanning] = useState(false);
  const [kindPicker, setKindPicker] = useState(false);
  const [manualCode, setManualCode] = useState(false);
  const dirty = useRef(false);
  const saved = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  /** Images sealed during this edit — deleted if the edit is abandoned. */
  const freshImages = useRef<string[]>([]);

  // Latest draft for async handlers (photo/OCR) that resolve after re-renders.
  const draftRef = useRef(draft);
  useLayoutEffect(() => {
    draftRef.current = draft;
  });

  const def = categoryDef(draft.category);
  const isNew = !existing;
  const portrait = def.shape === 'card' && draft.orientation === 'portrait';

  /** A photo replaced or removed before saving is deleted now if it was added in this edit. */
  const dropIfFresh = (id?: string) => {
    if (!id || !freshImages.current.includes(id)) return;
    deleteImage(id);
    freshImages.current = freshImages.current.filter((x) => x !== id);
  };
  /** Field id → template index, so reordering never turns a template field into a custom one. */
  const matched = useMemo(() => matchTemplates(def, draft.fields), [def, draft.fields]);

  const update = useCallback((patch: Partial<DraftItem> | ((d: DraftItem) => Partial<DraftItem>)) => {
    dirty.current = true;
    setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  }, []);

  const setField = useCallback(
    (id: string, next: VaultField) => update((d) => ({ fields: d.fields.map((f) => (f.id === id ? next : f)) })),
    [update],
  );

  // Live preview, from the same summariser the list uses.
  const preview = useMemo(() => {
    const item = {
      ...draft,
      id: draft.id ?? 'draft',
      schema: 2 as const,
      createdAt: 0,
      updatedAt: 0,
      title: draft.title || def.titlePlaceholder.replace(/^e\.g\.\s*/, ''),
    };
    return { item, summary: summarize(item) };
  }, [draft, def]);

  // ---- leaving: confirm discard, clean up images from an abandoned edit
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (saved.current || !dirty.current) {
          if (!saved.current) freshImages.current.forEach(deleteImage);
          return;
        }
        e.preventDefault();
        confirm({
          title: 'Discard changes?',
          message: 'Your edits to this item won’t be saved.',
          confirmLabel: 'Discard',
          cancelLabel: 'Keep editing',
          destructive: true,
        }).then((discard) => {
          if (!discard) return;
          freshImages.current.forEach(deleteImage);
          dirty.current = false;
          navigation.dispatch(e.data.action);
        });
      }),
    [navigation],
  );

  const changeCategory = (c: Category) => {
    const next = categoryDef(c);
    update((d) => ({
      category: c,
      color: d.color === categoryDef(d.category).color ? next.color : d.color,
      // Carry over anything the user typed; drop untouched template fields.
      fields: seedFields(
        next,
        d.fields.filter((f) => f.value.trim() !== ''),
      ),
    }));
  };

  // ---- photos
  /** Set once the user picks an orientation by hand; scans stop overriding it from then on. */
  const orientationChosen = useRef(!!existing?.orientation);
  const setOrientation = (orientation: Orientation) => {
    orientationChosen.current = true;
    update({ orientation });
  };

  /** Normalise → (orientation, OCR) → encrypt one image into the draft. Always deletes `original`. */
  const ingest = async (side: 'front' | 'back', original: string) => {
    let normalised: string | undefined;
    try {
      const img = await normaliseImage(original);
      normalised = img.uri;

      // The scanner hands back a tight crop of the card, so its shape is the card's.
      if (side === 'front' && def.shape === 'card' && !orientationChosen.current && mounted.current) {
        const orientation: Orientation = img.height > img.width * 1.1 ? 'portrait' : 'landscape';
        if (orientation !== (draftRef.current.orientation ?? 'landscape')) update({ orientation });
      }

      let filled = 0;
      if (side === 'front' && def.ocr) {
        const ocr = await recogniseCard(normalised, draftRef.current.category).catch(() => null);
        if (ocr) {
          const fields = draftRef.current.fields.map((f) => {
            const v =
              f.role === 'number'
                ? ocr.number
                : f.kind === 'iban'
                  ? ocr.iban
                  : f.role === 'expiry'
                    ? f.kind === 'date'
                      ? ocr.expiryDate
                      : ocr.expiry
                    : f.role === 'holder'
                      ? ocr.holder
                      : undefined;
            if (!v || f.value.trim()) return f;
            filled++;
            return { ...f, value: v };
          });
          if (filled && mounted.current) update({ fields });
        }
      }

      const id = await sealImageFile(normalised);
      normalised = undefined; // sealImageFile removed it
      if (!mounted.current) {
        // Editor closed (or vault locked) while we were working.
        deleteImage(id);
        return;
      }
      freshImages.current.push(id);
      dropIfFresh(draftRef.current.images[side]);
      update((d) => ({ images: { ...d.images, [side]: id } }));
      if (filled > 0) toast(`Filled ${filled} field${filled === 1 ? '' : 's'} from the image — check them`, 'zap');
    } finally {
      // Never leave a plaintext capture behind, whatever happened above.
      deleteFileQuietly(original);
      deleteFileQuietly(normalised);
    }
  };

  const withBusy = async (side: 'front' | 'back', work: () => Promise<void>) => {
    setBusyPhoto(side);
    try {
      await work();
    } catch (e) {
      if (mounted.current && !(e instanceof VaultLockedError)) {
        notify('Couldn’t add photo', e instanceof Error ? e.message : 'Please try again.', 'image');
      }
    } finally {
      if (mounted.current) setBusyPhoto(null);
    }
  };

  /**
   * Camera path: the platform document scanner (ML Kit on Android, VisionKit on
   * iOS) finds the edges, straightens perspective and tilt, and lets the user
   * drag each corner. Scanning the front of an empty card also offers the back
   * in the same session.
   */
  const scan = async (side: 'front' | 'back') => {
    const bothSides = def.shape === 'card' && side === 'front' && !draftRef.current.images.back;
    let pages: string[];
    try {
      const res = await suspend(() =>
        DocumentScanner.scanDocument({ maxNumDocuments: bothSides ? 2 : 1, croppedImageQuality: 100 }),
      );
      if (res.status === ScanDocumentResponseStatus.Cancel || !res.scannedImages?.length) return;
      pages = res.scannedImages.map((p) => (p.startsWith('/') ? `file://${p}` : p));
    } catch (e) {
      notify(
        'Scanner unavailable',
        `${e instanceof Error ? e.message : 'The document scanner couldn’t start.'}\n\nYou can still add a photo from your library.`,
        'camera-off',
      );
      return;
    }
    const [first, second, ...extra] = pages;
    extra.forEach(deleteFileQuietly);
    await withBusy(side, () => ingest(side, first));
    if (bothSides && second && mounted.current) await withBusy('back', () => ingest('back', second));
    else deleteFileQuietly(second);
  };

  /**
   * Library path. `quality: 1` avoids re-compression issues on Android content
   * URIs (normaliseImage re-encodes anyway). On Android, `allowsEditing` opens a
   * free-form rectangular cropper; iOS's built-in picker forces a square crop so
   * it stays off there.
   */
  const pickFromLibrary = async (side: 'front' | 'back') => {
    let picked: ImagePicker.ImagePickerResult;
    try {
      picked = await suspend(() =>
        ImagePicker.launchImageLibraryAsync({
          mediaTypes: 'images',
          quality: 1,
          allowsEditing: Platform.OS === 'android',
          exif: false,
        }),
      );
    } catch (e) {
      notify('Couldn’t open your photos', e instanceof Error ? e.message : 'Please try again.', 'image');
      return;
    }
    const uri = picked.canceled ? undefined : picked.assets?.[0]?.uri;
    if (uri) await withBusy(side, () => ingest(side, uri));
  };

  /**
   * One hand-off at a time. The scanner keeps a single pending callback, so a
   * second launch (a quick double tap) would orphan the first promise and
   * leave auto-lock suspended for the rest of the session.
   */
  const handoff = useRef(false);
  const exclusive = (fn: (side: 'front' | 'back') => Promise<void>) => async (side: 'front' | 'back') => {
    if (handoff.current || busyPhoto) return;
    handoff.current = true;
    try {
      await fn(side);
    } finally {
      handoff.current = false;
    }
  };
  const scanSide = exclusive(scan);
  const pickSide = exclusive(pickFromLibrary);

  const removePhoto = (side: 'front' | 'back') => {
    dropIfFresh(draftRef.current.images[side]);
    update((d) => ({ images: { ...d.images, [side]: undefined } }));
  };

  // ---- save
  const onSave = async () => {
    const problems = draft.fields.map((f) => validateField(f)).filter(Boolean);
    const proceed = async () => {
      setSaving(true);
      try {
        const item = await save(draft);
        saved.current = true;
        toast(isNew ? 'Saved to vault' : 'Changes saved', 'lock');
        if (isNew) navigation.replace('Detail', { id: item.id });
        else navigation.goBack();
      } catch (e) {
        notify('Couldn’t save', e instanceof Error ? e.message : 'Please try again.', 'alert-circle');
      } finally {
        setSaving(false);
      }
    };
    if (!draft.title.trim()) {
      notify('Name this item', 'Give it a name so you can find it later.', 'edit-3');
      return;
    }
    if (problems.length) {
      const ok = await confirm({
        title: 'Save anyway?',
        message: `${problems.length} field${problems.length === 1 ? ' looks' : 's look'} off:\n\n• ${problems.join('\n• ')}`,
        confirmLabel: 'Save anyway',
        cancelLabel: 'Fix',
        icon: 'alert-circle',
      });
      if (!ok) return;
    }
    proceed();
  };

  const addField = (kind: FieldKind) => {
    setKindPicker(false);
    update((d) => ({ fields: [...d.fields, newCustomField(kind)] }));
  };

  const siblings = CATEGORY_LIST.filter((c) => c.group === def.group);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Header
        title={isNew ? `New ${def.label.toLowerCase()}` : 'Edit'}
        onBack={navigation.goBack}
        backIcon="x"
        right={<Button label="Save" onPress={onSave} loading={saving} style={styles.saveTop} />}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* ---------- preview */}
          {def.shape !== 'plain' && (
            <View style={styles.preview} pointerEvents={def.shape === 'card' && draft.images.front ? 'auto' : 'none'}>
              <View style={styles.previewItem}>
                {def.shape === 'card' && draft.images.front ? (
                  <FlipCard
                    front={draft.images.front}
                    back={draft.images.back}
                    portrait={portrait}
                    hidden={false}
                    onAccent
                    backFallback={<CardFace item={preview.item} summary={preview.summary} />}
                  />
                ) : def.shape === 'card' ? (
                  <View style={{ alignItems: 'center' }}>
                    <CardFace item={preview.item} summary={preview.summary} />
                  </View>
                ) : (
                  <TicketView item={preview.item} summary={preview.summary} />
                )}
              </View>
              <PocketLip />
            </View>
          )}

          {isNew && siblings.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              style={styles.chipsScroll}
            >
              {siblings.map((c) => (
                <Chip
                  key={c.key}
                  label={c.label}
                  active={c.key === draft.category}
                  onPress={() => changeCategory(c.key)}
                />
              ))}
            </ScrollView>
          )}

          {/* ---------- photos */}
          <View style={styles.block}>
            <Text style={type.heading}>{def.shape === 'ticket' ? 'Photo of the pass' : 'Photos'}</Text>
            <View style={styles.photoRow}>
              <PhotoSlot
                label={def.shape === 'ticket' ? 'Pass' : 'Front'}
                imageId={draft.images.front}
                busy={busyPhoto === 'front'}
                portrait={portrait}
                hint={def.ocr ? 'Scan or pick to auto-fill' : undefined}
                onCamera={() => scanSide('front')}
                onLibrary={() => pickSide('front')}
                onRemove={() => removePhoto('front')}
              />
              {def.shape === 'card' ? (
                <PhotoSlot
                  label="Back"
                  imageId={draft.images.back}
                  busy={busyPhoto === 'back'}
                  portrait={portrait}
                  onCamera={() => scanSide('back')}
                  onLibrary={() => pickSide('back')}
                  onRemove={() => removePhoto('back')}
                />
              ) : (
                <View style={{ flex: 1 }} />
              )}
            </View>
            {def.shape === 'card' && (
              <View style={styles.orientRow}>
                <Text style={type.small}>Card shape</Text>
                <View style={styles.orientPicker}>
                  <Segmented
                    options={[
                      { value: 'landscape' as Orientation, label: 'Horizontal' },
                      { value: 'portrait' as Orientation, label: 'Vertical' },
                    ]}
                    value={draft.orientation ?? 'landscape'}
                    onChange={setOrientation}
                  />
                </View>
              </View>
            )}
            <Text style={type.caption}>
              {def.shape === 'card'
                ? 'Scan auto-crops and straightens the card (on Android it also includes a gallery picker). Library lets you crop on Android and still runs text recognition on empty fields.'
                : 'Scan a paper pass, or pick a screenshot from your library.'}
            </Text>
            <View style={styles.optionCard}>
              <SwitchRow
                icon="eye-off"
                label="Sensitive photos"
                detail="Blur the photos until you tap Show, and hide them again after a while."
                value={photosHidden(draft)}
                onChange={(hidePhotos) => update({ hidePhotos })}
              />
            </View>
          </View>

          {/* ---------- name & colour */}
          <View style={styles.block}>
            <TextField
              label="Name"
              value={draft.title}
              onChangeText={(title) => update({ title })}
              placeholder={def.titlePlaceholder}
              autoCapitalize="words"
              returnKeyType="next"
            />
            {def.shape !== 'card' && (
              <TextField
                label="Subtitle"
                value={draft.subtitle ?? ''}
                onChangeText={(subtitle) => update({ subtitle })}
                placeholder="Optional, e.g. Return leg, Row with Sam"
              />
            )}
            <Text style={[type.overline, { marginTop: space.xs }]}>Colour</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches}>
              {SWATCHES.map((s) => {
                const active = (draft.color ?? def.color) === s.key;
                return (
                  <Tap
                    key={s.key}
                    onPress={() => update({ color: s.key })}
                    haptic
                    accessibilityLabel={`${s.label} colour`}
                    accessibilityState={{ selected: active }}
                    style={[styles.swatch, { backgroundColor: s.base, borderWidth: 1, borderColor: colors.cardEdge }, active && styles.swatchActive]}
                  >
                    {active && <Feather name="check" size={18} color={s.ink} />}
                  </Tap>
                );
              })}
            </ScrollView>
          </View>

          {/* ---------- fields */}
          <View style={styles.block}>
            <View style={styles.blockHead}>
              <Text style={type.heading}>Details</Text>
              <Button
                label="Add field"
                icon="plus"
                variant="ghost"
                onPress={() => setKindPicker(true)}
                style={styles.inlineBtn}
              />
            </View>
            {draft.fields.length === 0 && <Text style={type.small}>No fields yet. Add whatever you need to keep.</Text>}
            <FieldList
              fields={draft.fields}
              onReorder={(fields) => update({ fields })}
              renderRow={(f, handle) => {
                const template = matched.get(f.id);
                const isTemplate = template !== undefined;
                return (
                  <FieldEditor
                    field={f}
                    custom={!isTemplate}
                    dragHandle={handle}
                    placeholder={isTemplate ? def.fields[template].placeholder : undefined}
                    onChange={(next) => setField(f.id, next)}
                    onRemove={
                      isTemplate ? undefined : () => update((d) => ({ fields: d.fields.filter((x) => x.id !== f.id) }))
                    }
                  />
                );
              }}
            />
            <Text style={type.caption}>
              Empty fields aren’t saved. “Masked” values stay hidden until you reveal them. Long-press a field to move
              it.
            </Text>
          </View>

          {/* ---------- barcode */}
          {def.supportsBarcode && (
            <View style={styles.block}>
              <Text style={type.heading}>Barcode or QR code</Text>
              {draft.barcode?.value ? (
                <View style={styles.codeCard}>
                  {canRender(draft.barcode.format) ? (
                    <BarcodeView barcode={draft.barcode} size={130} />
                  ) : (
                    <Text style={type.small}>
                      {BARCODE_FORMAT_LABEL[draft.barcode.format]} saved. Add a photo of the pass so you can show it at
                      the gate.
                    </Text>
                  )}
                  <View style={styles.codeActions}>
                    <Button
                      label="Rescan"
                      icon="maximize"
                      variant="secondary"
                      onPress={() => setScanning(true)}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label="Remove"
                      icon="trash-2"
                      variant="danger"
                      onPress={() => update({ barcode: undefined })}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              ) : manualCode ? (
                <ManualCode
                  onDone={(value, format) => {
                    setManualCode(false);
                    if (value) update({ barcode: { value, format } });
                  }}
                />
              ) : (
                <View style={styles.codeActions}>
                  <Button
                    label="Scan code"
                    icon="maximize"
                    variant="secondary"
                    onPress={() => setScanning(true)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Type it"
                    icon="type"
                    variant="secondary"
                    onPress={() => setManualCode(true)}
                    style={{ flex: 1 }}
                  />
                </View>
              )}
            </View>
          )}

          {/* ---------- notes */}
          <View style={styles.block}>
            <TextField
              label="Notes"
              value={draft.notes ?? ''}
              onChangeText={(notes) => update({ notes })}
              placeholder="Anything else worth keeping"
              multiline
            />
          </View>

          <Button
            label={isNew ? 'Save to vault' : 'Save changes'}
            icon="lock"
            size="lg"
            onPress={onSave}
            loading={saving}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <ScannerModal
        visible={scanning}
        onClose={() => setScanning(false)}
        onScanned={(b) => {
          setScanning(false);
          update({ barcode: b });
          toast(`${BARCODE_FORMAT_LABEL[b.format]} captured`, 'check');
        }}
      />

      <Sheet
        visible={kindPicker}
        onClose={() => setKindPicker(false)}
        title="Add a field"
        subtitle="Choose what it holds. Passwords and PINs are masked automatically."
      >
        <View style={styles.kindGrid}>
          {CUSTOM_FIELD_KINDS.map((k) => (
            <Tap
              key={k}
              style={styles.kindItem}
              onPress={() => addField(k)}
              accessibilityLabel={`Add ${KINDS[k].label} field`}
            >
              <Feather name={KIND_ICON[k] ?? 'type'} size={18} color={colors.link} />
              <Text style={[type.small, { color: colors.text }]}>{KINDS[k].label}</Text>
              {KINDS[k].sensitive && <Feather name="lock" size={11} color={colors.textMute} />}
            </Tap>
          ))}
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

const KIND_ICON: Partial<Record<FieldKind, keyof typeof Feather.glyphMap>> = {
  text: 'type',
  code: 'hash',
  password: 'key',
  pin: 'grid',
  date: 'calendar',
  phone: 'phone',
  email: 'at-sign',
};

function PhotoSlot({
  label,
  imageId,
  busy,
  portrait,
  hint,
  onCamera,
  onLibrary,
  onRemove,
}: {
  label: string;
  imageId?: string;
  busy: boolean;
  portrait?: boolean;
  hint?: string;
  onCamera: () => void;
  onLibrary: () => void;
  onRemove: () => void;
}) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { uri } = useImage(imageId);
  return (
    <View style={styles.slot}>
      <View style={[styles.slotImage, { aspectRatio: portrait ? 1 / CARD_ASPECT : CARD_ASPECT }]}>
        {busy ? (
          <View style={styles.slotCenter}>
            <ActivityIndicator color={colors.link} />
            <Text style={type.caption}>Encrypting…</Text>
          </View>
        ) : uri ? (
          <>
            <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <View style={styles.slotRemove}>
              <IconButton icon="x" label={`Remove ${label} photo`} size={28} onPress={onRemove} />
            </View>
          </>
        ) : (
          <View style={styles.slotCenter}>
            <Feather name="camera" size={20} color={colors.textMute} />
            <Text style={type.caption}>{hint ?? label}</Text>
          </View>
        )}
      </View>
      <View style={styles.slotActions}>
        <Tap style={styles.slotBtn} onPress={onCamera} disabled={busy} accessibilityLabel={`Scan ${label}`}>
          <Feather name="maximize" size={14} color={colors.text} />
          <Text style={styles.slotBtnText}>Scan</Text>
        </Tap>
        <Tap style={styles.slotBtn} onPress={onLibrary} disabled={busy} accessibilityLabel={`Choose ${label} photo`}>
          <Feather name="image" size={14} color={colors.text} />
          <Text style={styles.slotBtnText}>Library</Text>
        </Tap>
      </View>
    </View>
  );
}

function ManualCode({ onDone }: { onDone: (value: string, format: BarcodeFormat) => void }) {
  const styles = useStyles();
  const [value, setValue] = useState('');
  const [format, setFormat] = useState<BarcodeFormat>('qr');
  return (
    <View style={{ gap: space.md }}>
      <TextField
        value={value}
        onChangeText={setValue}
        placeholder="Code value"
        autoCapitalize="characters"
        autoCorrect={false}
        mono
        autoFocus
      />
      <Segmented
        options={[
          { value: 'qr' as BarcodeFormat, label: 'QR' },
          { value: 'code128' as BarcodeFormat, label: 'Code 128' },
          { value: 'ean13' as BarcodeFormat, label: 'EAN-13' },
        ]}
        value={format}
        onChange={setFormat}
      />
      <View style={styles.codeActions}>
        <Button label="Cancel" variant="secondary" onPress={() => onDone('', format)} style={{ flex: 1 }} />
        <Button
          label="Use code"
          onPress={() => onDone(value.trim(), format)}
          disabled={!value.trim()}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    saveTop: { minHeight: 40, paddingHorizontal: space.lg },
    scroll: { padding: space.xl, paddingTop: space.sm, paddingBottom: space.xxxl, gap: space.xl },
    preview: { backgroundColor: colors.accent, marginHorizontal: -space.xl, marginTop: -space.sm },
    previewItem: { paddingHorizontal: space.xl, paddingTop: space.xl, marginBottom: -space.sm },
    chipsScroll: { marginHorizontal: -space.xl },
    chips: { gap: space.sm, paddingHorizontal: space.xl },
    block: { gap: space.md },
    blockHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    inlineBtn: { minHeight: 32, paddingHorizontal: space.sm },
    photoRow: { flexDirection: 'row', gap: space.md },
    orientRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
    orientPicker: { width: 220 },
    optionCard: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      overflow: 'hidden',
    },
    slot: { flex: 1, gap: space.sm },
    slotImage: {
      borderRadius: radii.md,
      backgroundColor: colors.sunken,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.lineStrong,
      overflow: 'hidden',
    },
    slotCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
    slotRemove: { position: 'absolute', top: 6, right: 6 },
    slotActions: { flexDirection: 'row', gap: space.xs },
    slotBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      height: 34,
      borderRadius: radii.sm,
      backgroundColor: colors.raised,
    },
    slotBtnText: { color: colors.text, fontSize: 12, fontFamily: font.semibold },
    swatches: { gap: space.sm, paddingVertical: 2 },
    swatch: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    swatchActive: { borderWidth: 3, borderColor: colors.text },
    codeCard: { gap: space.lg, padding: space.lg, backgroundColor: colors.surface, borderRadius: radii.lg },
    codeActions: { flexDirection: 'row', gap: space.sm },
    kindGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
    kindItem: {
      width: '48.5%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      padding: space.md,
      borderRadius: radii.md,
      backgroundColor: colors.raised,
    },
  }),
);
