import type { Category } from '@/domain/types';

export type RootStackParamList = {
  Home: undefined;
  Detail: { id: string };
  /** Edit an existing item (`id`) or create one of `category`. */
  Editor: { id?: string; category?: Category };
  Settings: undefined;
  /** Full-screen, high-contrast barcode for scanning at a gate or till. */
  Present: { id: string };
};
