import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Toast } from '@/components/Toast';
import { hideToast, useToast } from '@/lib/toast';
import { CHAT_BAR_HEIGHT, TAB_BAR_HEIGHT, spacing } from '@/theme';

/** Floats above the tab bar or the keyboard (and above the chat's input bar) on every screen. */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const toast = useToast((s) => s.toast);
  const onChat = usePathname() === '/';
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardDidShow', (e) => setKeyboard(e.endCoordinates.height)),
      Keyboard.addListener('keyboardDidHide', () => setKeyboard(0)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  const bottom =
    (keyboard || TAB_BAR_HEIGHT) + insets.bottom + spacing.lg + (onChat ? CHAT_BAR_HEIGHT : 0);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <Toast toast={toast} onHide={hideToast} />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { position: 'absolute', left: 0, right: 0 } });
