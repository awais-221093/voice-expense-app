import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { NoteRecorder } from '@/features/recording/useNoteRecorder';
import { MIN_TOUCH, useTheme } from '@/theme';

/** The chat's round button: the mic (hold or tap, per settings), or Send once there is text. */
export function MicButton({
  recorder,
  onSend,
}: {
  recorder: NoteRecorder;
  /** Set when there is text to send. */
  onSend?: () => void;
}) {
  const c = useTheme();
  const { phase, mode, start, release, stop } = recorder;
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0);
  const listening = phase === 'listening';
  const send = phase === 'idle' ? onSend : undefined;

  useEffect(() => {
    if (listening && !reduceMotion) {
      pulse.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 150 });
    }
  }, [listening, reduceMotion, pulse]);

  const ring = useAnimatedStyle(() => ({
    opacity: pulse.value * 0.5,
    transform: [{ scale: 1 + pulse.value * 0.5 }],
  }));

  // One Pressable for every state: swapping it mid-press would lose the release of a held mic.
  const handlers = send
    ? { onPress: send }
    : mode === 'hold'
      ? { onPressIn: start, onPressOut: release }
      : { onPress: () => (listening ? stop() : phase === 'idle' && start()) };

  return (
    <View>
      <Animated.View style={[styles.ring, { backgroundColor: c.danger }, ring]} />
      <Pressable
        {...handlers}
        accessibilityRole="button"
        accessibilityLabel={
          send ? 'Send' : listening ? 'Recording. Release or tap to finish' : 'Record a money note'
        }
        accessibilityHint={
          send
            ? undefined
            : mode === 'hold'
              ? 'Double tap and hold, say for example: 100 rupees for eggs from salary, then release'
              : 'Double tap, speak, and tap again or pause to finish'
        }
        // Hold-to-talk needs a confident press, and a thumb drifts while speaking.
        hitSlop={12}
        pressRetentionOffset={80}
        style={({ pressed }) => [
          styles.circle,
          {
            backgroundColor: listening ? c.danger : c.primary,
            transform: [{ scale: listening ? 1.2 : pressed ? 1.08 : 1 }],
          },
        ]}>
        {phase === 'stopping' ? (
          <ActivityIndicator color={c.primaryText} />
        ) : (
          <MaterialCommunityIcons
            name={send ? 'send' : listening ? 'waveform' : 'microphone'}
            size={24}
            color={c.primaryText}
          />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { ...StyleSheet.absoluteFill, borderRadius: MIN_TOUCH / 2 },
  circle: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
