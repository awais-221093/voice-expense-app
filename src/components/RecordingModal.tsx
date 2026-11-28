import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui';
import { useRecorder } from '@/features/recording/RecorderProvider';
import { useSettings } from '@/features/settings/store';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

const MIC_SIZE = 96;

export function RecordingModal({ onClose }: { onClose: () => void }) {
  const c = useTheme();
  const { phase, start, release, stop, liveText } = useRecorder();
  const recordingMode = useSettings((s) => s.settings.recordingMode);
  const listening = phase === 'listening';

  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (listening && !reduceMotion) {
      pulse.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 150 });
    }
  }, [listening, reduceMotion, pulse]);

  const ring = useAnimatedStyle(() => ({
    opacity: 0.15 + pulse.value * 0.3,
    transform: [{ scale: 1 + pulse.value * 0.4 }],
  }));

  const handlers =
    recordingMode === 'hold'
      ? { onPressIn: start, onPressOut: release }
      : { onPress: () => (listening ? stop() : phase === 'idle' && start()) };

  function handleClose() {
    if (listening) stop();
    onClose();
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleClose} statusBarTranslucent>
      <View style={[styles.backdrop, { backgroundColor: c.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: c.surface }]}>
          <View style={styles.header}>
            <Pressable
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={24} color={c.text} />
            </Pressable>
            <AppText variant="title" accessibilityRole="header">
              Record a note
            </AppText>
          </View>

          <View style={styles.body}>
            <AppText
              variant={liveText ? 'title' : 'body'}
              muted={!liveText}
              style={styles.transcript}
              numberOfLines={6}>
              {liveText || (recordingMode === 'hold'
                ? 'Hold the mic and speak'
                : 'Tap the mic to start recording')}
            </AppText>

            <View style={styles.micWrap}>
              <Animated.View
                style={[
                  styles.ring,
                  { backgroundColor: c.primary },
                  ring,
                ]}
              />
              <Pressable
                {...handlers}
                accessibilityRole="button"
                accessibilityLabel={listening ? 'Stop recording' : 'Start recording'}
                style={({ pressed }) => [
                  styles.mic,
                  {
                    backgroundColor: listening ? c.danger : c.primary,
                    transform: [{ scale: pressed || listening ? 1.05 : 1 }],
                  },
                ]}>
                <MaterialCommunityIcons
                  name={listening ? 'waveform' : 'microphone'}
                  size={40}
                  color={c.primaryText}
                />
              </Pressable>
            </View>

            {phase !== 'idle' && (
              <View style={styles.statusRow}>
                <View style={[styles.dot, { backgroundColor: c.danger }]} />
                <AppText variant="label" color={c.primary}>
                  {phase === 'stopping' ? 'FINISHING…' : 'LISTENING'}
                </AppText>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  sheet: {
    width: '85%',
    maxWidth: 400,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  closeBtn: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },
  transcript: { textAlign: 'center', minHeight: 60 },
  micWrap: {
    width: MIC_SIZE + 32,
    height: MIC_SIZE + 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: MIC_SIZE,
    height: MIC_SIZE,
    borderRadius: MIC_SIZE / 2,
  },
  mic: {
    width: MIC_SIZE,
    height: MIC_SIZE,
    borderRadius: MIC_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
