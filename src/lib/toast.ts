// One app-wide toast. A store (not a context) so any route, and non-React code, can show one.
import { create } from 'zustand';

export interface ToastData {
  /** Changes for every new toast so the timer restarts. */
  key: string;
  title: string;
  lines?: string[];
  tone?: 'success' | 'review' | 'info';
  action?: { label: string; onPress: () => void };
  durationMs?: number;
}

export const useToast = create<{ toast: ToastData | null }>()(() => ({ toast: null }));
export const showToast = (toast: ToastData) => useToast.setState({ toast });
export const hideToast = () => useToast.setState({ toast: null });
