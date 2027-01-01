import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui';
import type { Reply } from '@/features/chat/reply';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

/** Shared by both sides of the chat. */
export const bubbleStyle: ViewStyle = {
  maxWidth: '85%',
  paddingHorizontal: spacing.md,
  paddingVertical: spacing.sm,
  borderRadius: radius.lg,
  gap: spacing.xs,
};

/** A message from the app. The icon and words carry the state, so colour is never the only signal. */
export function ReplyBubble({
  reply,
  onPress,
  hint,
  announce,
  children,
}: {
  reply: Reply;
  onPress?: () => void;
  hint?: string;
  announce?: boolean;
  children?: ReactNode;
}) {
  const c = useTheme();
  const { icon, color } = {
    pending: { icon: 'clock-outline' as const, color: c.textMuted },
    saved: { icon: 'check-circle' as const, color: c.inflow },
    answer: { icon: 'information' as const, color: c.primary },
    ask: { icon: 'help-circle' as const, color: c.review },
    review: { icon: 'alert-circle' as const, color: c.review },
    failed: { icon: 'close-circle' as const, color: c.danger },
  }[reply.state];

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      // Not one single element for TalkBack: the lines and buttons inside must stay reachable.
      accessible={!!onPress && !children}
      accessibilityLiveRegion={announce ? 'polite' : 'none'}
      style={({ pressed }) => [
        bubbleStyle,
        styles.theirs,
        { backgroundColor: pressed ? c.surfaceAlt : c.surface, borderColor: c.border },
      ]}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityHint={onPress ? hint : undefined}
        style={styles.titleRow}>
        {reply.title === 'Understanding…' ? (
          <ActivityIndicator size="small" color={color} />
        ) : (
          <MaterialCommunityIcons name={icon} size={18} color={color} />
        )}
        <AppText variant="bodyStrong" color={color} style={styles.shrink}>
          {reply.title}
        </AppText>
      </Pressable>
      {reply.detail && (
        <AppText variant="small" muted>
          {reply.detail}
        </AppText>
      )}
      {children}
    </Pressable>
  );
}

/** A text button inside a bubble. */
export function Action({ title, onPress }: { title: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.action}>
      <AppText variant="bodyStrong" color={c.primary}>
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  theirs: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  action: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center' },
});
