import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { useImage } from '@/hooks/useImage';
import { colors, radii, shadow, space, type } from '@/theme/theme';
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

const SPRING = { damping: 18, stiffness: 140, mass: 0.9 };

/**
 * The card as you'd hold it: the real front and back photos, swipe sideways
 * (or tap) to turn it over. Without a back photo the reverse side shows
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
}: {
  front: string;
  back?: string;
  portrait: boolean;
  hidden: boolean;
  backFallback?: ReactNode;
  width?: number;
}) {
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
    .enabled(canFlip)
    .maxDuration(250)
    .onEnd((_e, ok) => {
      if (ok) settle(Math.round(rot.value / 180) * 180 + 180);
    });

  const hold = Gesture.LongPress()
    .enabled(!hidden)
    .minDuration(400)
    .onStart(() => {
      scheduleOnRN(setViewer, true);
    });

  const gesture = Gesture.Exclusive(pan, hold, tap);

  // Each face is visible only while it points at the viewer; opacity switching is
  // reliable on both platforms where backfaceVisibility isn't.
  const frontStyle = useAnimatedStyle(() => faceTransform(rot.value));
  const backStyle = useAnimatedStyle(() => faceTransform(rot.value + 180));
  const liftStyle = useAnimatedStyle(() => {
    // A little lift mid-turn sells the depth.
    const n = Math.abs(((rot.value % 180) + 180) % 180);
    return { transform: [{ scale: interpolate(n, [0, 90, 180], [1, 0.94, 1]) }] };
  });

  return (
    <View style={{ alignItems: 'center', gap: space.sm }}>
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[{ width, height }, liftStyle]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={showingBack ? 'Back of card' : 'Front of card'}
          accessibilityHint={canFlip ? 'Swipe sideways or tap to turn the card over. Long press to view full screen.' : 'Long press to view full screen.'}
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

      {canFlip && (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.dot, !showingBack && styles.dotOn]} />
          <View style={[styles.dot, showingBack && styles.dotOn]} />
          <Text style={[type.caption, { marginLeft: space.xs }]}>{showingBack ? 'Back' : 'Front'} · swipe to flip</Text>
        </View>
      )}

      <PhotoViewer
        id={showingBack ? back : front}
        visible={viewer && !hidden && (!showingBack || !!back)}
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

function PhotoViewer({ id, visible, onClose }: { id?: string; visible: boolean; onClose: () => void }) {
  const { uri } = useImage(id, visible);
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.viewer}>
        {uri && <Image source={{ uri }} style={styles.full} resizeMode="contain" />}
        <View style={[styles.close, { top: insets.top + space.md }]}>
          <IconButton icon="x" label="Close" onPress={onClose} />
        </View>
      </View>
      <PrivacyShield />
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  veilText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.lineStrong },
  dotOn: { backgroundColor: colors.accent },
  viewer: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  full: { width: '100%', height: '80%' },
  close: { position: 'absolute', right: space.lg },
});
