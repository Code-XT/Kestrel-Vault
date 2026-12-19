import { useEffect, useState } from 'react';
import { loadImage } from '@/services/images';

/** Decrypts an image blob on demand (only when `enabled`), via the session LRU. */
export function useImage(id: string | undefined, enabled = true) {
  const key = id && enabled ? id : null;
  const [state, setState] = useState<{ key: string | null; uri: string | null }>({ key: null, uri: null });

  useEffect(() => {
    if (!key) return;
    let alive = true;
    loadImage(key)
      .then((uri) => alive && setState({ key, uri }))
      .catch(() => alive && setState({ key, uri: null }));
    return () => {
      alive = false;
    };
  }, [key]);

  // Results for a previous id are ignored rather than cleared in an effect.
  const ready = state.key === key;
  return { uri: ready ? state.uri : null, loading: !!key && !ready };
}
