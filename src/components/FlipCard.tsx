import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { useImage } from '@/hooks/useImage';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { IconButton } from './ui/primitives';
import { PrivacyShield } from './ui/PrivacyShield';

/** ISO/IEC 7810 ID-1, the size of bank cards and most ID cards. */
export const CARD_ASPECT = 1.586;

/** Card size shared with CardFace, so a photo card and a drawn card line up. */
export function useCardSize(portrait: boolean, widthProp?: number) {
  const { width: screen } = useWindowDimensions();
  const width =
    widthProp ?? (portrait ? Math.min((screen - space.xl * 2) * 0.62, 270) : Math.min(screen - space.xl * 2, 420));
  return { width, height: portrait ? width * CARD_ASPECT : width / CARD_ASPECT };
}

function fitSize(natAspect: number, maxW: number, maxH: number) {
  if (maxW / maxH > natAspect) {
    return { width: maxH * natAspect, height: maxH };
  }
  return { width: maxW, height: maxW / natAspect };
}

const SPRING = { damping: 18, stiffness: 140, mass: 0.9 };

/**
 * The card as you'd hold it: the real front and back photos, swipe sideways
 * to turn it over, tap to open it enlarged in a popup frame (rotated into
 * landscape for landscape images). Without a back photo the reverse side shows
 * `backFallback` (the drawn card with its details).
 *
 * `hidden` blurs and dims the photos (payment cards until revealed); they are
 * still decrypted in memory, but nothing legible reaches the screen.
 */
export function FlipCard({
  front,
  back,
  portrait,
  hidden,
  backFallback,
  width: widthProp,
  onAccent = false,
}: {
  front: string;
  back?: string;
  portrait: boolean;
  hidden: boolean;
  backFallback?: ReactNode;
  width?: number;
  /** Lying on cobalt: captions switch to light ink. */
  onAccent?: boolean;
}) {
  const { type } = useTheme();
  const styles = useStyles();
  const { width, height } = useCardSize(portrait, widthProp);
  const rot = useSharedValue(0);
  const start = useSharedValue(0);
  const [showingBack, setShowingBack] = useState(false);
  const [viewer, setViewer] = useState(false);
  // Hiding the photos (auto-hide, Hide card) also closes the full-screen view,
  // so revealing again doesn't reopen it unasked.
  const [wasHidden, setWasHidden] = useState(hidden);
  if (wasHidden !== hidden) {
    setWasHidden(hidden);
    if (hidden) setViewer(false);
  }
  const canFlip = !!back || !!backFallback;
  const canView = !hidden && (!showingBack || !!back || !!backFallback);

  const settle = (target: number) => {
    'worklet';
    rot.value = withSpring(target, SPRING);
    const isBack = Math.abs(Math.round(target / 180)) % 2 === 1;
    scheduleOnRN(setShowingBack, isBack);
    scheduleOnRN(tick);
  };

  const pan = Gesture.Pan()
    .enabled(canFlip)
    // Horizontal only, so the screen still scrolls vertically.
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onBegin(() => {
      start.value = rot.value;
    })
    .onUpdate((e) => {
      rot.value = start.value + (e.translationX / width) * 180;
    })
    .onEnd((e) => {
      // A flick carries it over even if the drag was short.
      const projected = rot.value + (e.velocityX / width) * 45;
      settle(Math.round(projected / 180) * 180);
    });

  const tap = Gesture.Tap()
    .enabled(canView)
    .maxDuration(250)
    .onEnd((_e, ok) => {
      if (ok) scheduleOnRN(setViewer, true);
    });

  const gesture = Gesture.Exclusive(pan, tap);

  // Each face is visible only while it points at the viewer; opacity switching is
  // reliable on both platforms where backfaceVisibility isn't.
  const frontStyle = useAnimatedStyle(() => faceTransform(rot.value));
  const backStyle = useAnimatedStyle(() => faceTransform(rot.value + 180));
  const liftStyle = useAnimatedStyle(() => {
    // A little lift mid-turn sells the depth.
    const n = Math.abs(((rot.value % 180) + 180) % 180);
    return { transform: [{ scale: interpolate(n, [0, 90, 180], [1, 0.94, 1]) }] };
  });

  const hint = canFlip
    ? canView
      ? 'Swipe sideways to turn the card over. Tap to view enlarged.'
      : 'Swipe sideways to turn the card over.'
    : canView
      ? 'Tap to view enlarged.'
      : undefined;

  return (
    <View style={{ alignItems: 'center', gap: space.sm }}>
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[{ width, height }, liftStyle]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={showingBack ? 'Back of card' : 'Front of card'}
          accessibilityHint={hint}
        >
          <Animated.View style={[StyleSheet.absoluteFill, frontStyle]}>
            <PhotoFace id={front} hidden={hidden} />
          </Animated.View>
          {canFlip && (
            <Animated.View style={[StyleSheet.absoluteFill, backStyle]}>
              {back ? <PhotoFace id={back} hidden={hidden} /> : backFallback}
            </Animated.View>
          )}
        </Animated.View>
      </GestureDetector>

      {canFlip ? (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View
            style={[
              styles.dot,
              onAccent && styles.dotLight,
              !showingBack && (onAccent ? styles.dotLightOn : styles.dotOn),
            ]}
          />
          <View
            style={[
              styles.dot,
              onAccent && styles.dotLight,
              showingBack && (onAccent ? styles.dotLightOn : styles.dotOn),
            ]}
          />
          <Text style={[type.caption, { marginLeft: space.xs }, onAccent && styles.captionLight]}>
            {showingBack ? 'Back' : 'Front'}. Swipe to flip{canView ? ', tap to enlarge' : ''}
          </Text>
        </View>
      ) : canView ? (
        <Text style={[type.caption, onAccent && styles.captionLight]}>Tap to enlarge</Text>
      ) : null}

      <PhotoViewer
        id={showingBack ? back : front}
        portrait={portrait}
        fallback={showingBack && !back ? backFallback : undefined}
        visible={viewer && canView}
        onClose={() => setViewer(false)}
      />
    </View>
  );
}

function faceTransform(a: number) {
  'worklet';
  const n = ((a % 360) + 360) % 360;
  return {
    opacity: n < 90 || n > 270 ? 1 : 0,
    transform: [{ perspective: 1400 }, { rotateY: `${a}deg` }],
  };
}

function tick() {
  Haptics.selectionAsync().catch(() => {});
}

function PhotoFace({ id, hidden }: { id: string; hidden: boolean }) {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { uri, loading } = useImage(id);
  return (
    <View style={[styles.face, shadow.card]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={hidden ? 60 : 0} />
      ) : loading ? (
        <ActivityIndicator color={colors.textDim} />
      ) : (
        <Feather name="image" size={22} color={colors.textMute} />
      )}
      {hidden && uri && (
        <View style={styles.veil}>
          <Feather name="eye-off" size={20} color="#fff" />
          <Text style={styles.veilText}>Hidden</Text>
        </View>
      )}
    </View>
  );
}

function PhotoViewer({
  id,
  portrait,
  fallback,
  visible,
  onClose,
}: {
  id?: string;
  portrait: boolean;
  fallback?: ReactNode;
  visible: boolean;
  onClose: () => void;
}) {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { uri } = useImage(id, visible);
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const baseSize = useCardSize(portrait);
  const [dims, setDims] = useState<{ id: string; w: number; h: number } | null>(null);

  const hasPhotoDims = !!id && dims?.id === id;
  const isLandscape = hasPhotoDims ? dims.w > dims.h : !portrait;
  const natAspect = hasPhotoDims ? dims.w / dims.h : portrait ? 1 / CARD_ASPECT : CARD_ASPECT;

  const sidePad = space.lg;
  const topPad = Math.max(insets.top, space.md) + 52;
  const bottomPad = Math.max(insets.bottom, space.md) + 52;
  const availW = Math.max(120, screenW - insets.left - insets.right - sidePad * 2);
  const availH = Math.max(120, screenH - topPad - bottomPad);

  // Landscape images rotate 90° clockwise inside the portrait screen so they
  // fill the long axis while remaining inside a framed popup.
  const frame = isLandscape ? fitSize(natAspect, availH, availW) : fitSize(natAspect, availW, availH);
  const fallbackScale = frame.width / baseSize.width;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.viewerBackdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close enlarged card"
        />
        <View style={[styles.viewerCenter, { paddingTop: topPad, paddingBottom: bottomPad }]} pointerEvents="box-none">
          <View
            style={[
              styles.popupFrame,
              shadow.card,
              { width: frame.width, height: frame.height },
              isLandscape && styles.rotatedFrame,
            ]}
          >
            {id ? (
              uri ? (
                <Image
                  source={{ uri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="contain"
                  onLoad={(e) => {
                    const { width: w, height: h } = e.nativeEvent.source ?? {};
                    if (w > 0 && h > 0) setDims({ id, w, h });
                  }}
                />
              ) : (
                <ActivityIndicator color={colors.textDim} />
              )
            ) : fallback ? (
              <View style={{ width: baseSize.width, height: baseSize.height, transform: [{ scale: fallbackScale }] }}>
                {fallback}
              </View>
            ) : null}
          </View>
        </View>
        <View
          style={[styles.close, { top: Math.max(insets.top, space.md) + space.xs, right: insets.right + space.lg }]}
        >
          <IconButton icon="x" label="Close" onPress={onClose} />
        </View>
      </View>
      <PrivacyShield />
    </Modal>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    face: {
      flex: 1,
      borderRadius: radii.lg,
      overflow: 'hidden',
      backgroundColor: colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.lineStrong,
    },
    veil: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(8,9,12,0.55)',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    veilText: { color: '#fff', fontSize: 13, fontFamily: font.semibold },
    dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.lineStrong },
    dotOn: { backgroundColor: colors.accent },
    dotLight: { backgroundColor: colors.lining },
    dotLightOn: { backgroundColor: colors.accentInk },
    captionLight: { color: colors.onAccentDim },
    viewerBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.84)',
    },
    viewerCenter: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    popupFrame: {
      borderRadius: radii.xl,
      overflow: 'hidden',
      backgroundColor: colors.raised,
      borderWidth: 1,
      borderColor: colors.lineStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rotatedFrame: {
      transform: [{ rotate: '90deg' }],
    },
    close: { position: 'absolute' },
  }),
);
