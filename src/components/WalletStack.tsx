import React, { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { ItemSummary } from '@/domain/summary';
import type { VaultItem } from '@/domain/types';
import { space } from '@/theme/theme';
import { CardFace } from './CardFace';
import { CARD_ASPECT } from './FlipCard';
import { Tap } from './ui/Tap';

/**
 * Cards filed like a wallet: each one shows its top edge (issuer, name,
 * network), the last lies fully open. Drawn faces only: no photos are
 * decrypted for the home screen, and numbers stay masked.
 */
export const WalletStack = React.memo(function WalletStack({
  items,
  summaries,
  onOpen,
  onLongPress,
}: {
  items: VaultItem[];
  summaries: Record<string, ItemSummary>;
  onOpen: (id: string) => void;
  onLongPress: (id: string) => void;
}) {
  const { width: screen } = useWindowDimensions();
  const width = Math.min(screen - space.lg * 2, 460);
  const height = width / CARD_ASPECT;
  // Enough of each card to read its top line.
  const strip = Math.round(height * 0.3);
  // In the stack every card lies landscape, whatever its real shape.
  const flat = useMemo(() => items.map((it) => (it.orientation ? { ...it, orientation: undefined } : it)), [items]);

  return (
    <View style={[styles.stack, { width, height: strip * (flat.length - 1) + height }]}>
      {flat.map((it, i) => (
        <Tap
          key={it.id}
          onPress={() => onOpen(it.id)}
          onLongPress={() => onLongPress(it.id)}
          delayLongPress={300}
          style={[styles.slot, { top: i * strip }]}
          pressedStyle={{ transform: [{ translateY: -6 }] }}
          accessibilityLabel={`${it.title}. ${summaries[it.id]?.line ?? ''}`}
          accessibilityHint="Opens the card. Long press for more actions."
        >
          <CardFace item={it} summary={summaries[it.id]} width={width} />
        </Tap>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  stack: { alignSelf: 'center', marginTop: space.xs, marginBottom: space.sm },
  slot: { position: 'absolute', left: 0, right: 0 },
});
