import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { MicButton } from '@/components/MicButton';
import { AppText } from '@/components/ui';
import type { NoteRecorder } from '@/features/recording/useNoteRecorder';
import { CHAT_BAR_HEIGHT, MIN_TOUCH, spacing, useTheme } from '@/theme';

/** Text box + mic. While recording, the box shows what is being heard. */
export function ChatInput({
  ref,
  text,
  onChangeText,
  onSend,
  recorder,
}: {
  ref: Ref<ComponentRef<typeof TextInput>>;
  text: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  recorder: NoteRecorder;
}) {
  const c = useTheme();
  const { phase, liveText, mode } = recorder;
  const box = [styles.box, { backgroundColor: c.surfaceAlt }];

  return (
    <View style={[styles.bar, { backgroundColor: c.surface, borderTopColor: c.border }]}>
      <View style={styles.flex}>
        {/* Stays mounted while recording, so the keyboard (if open) doesn't jump. */}
        <TextInput
          ref={ref}
          style={[box, styles.input, { color: c.text }]}
          value={text}
          onChangeText={onChangeText}
          placeholder="Type an expense…"
          placeholderTextColor={c.textMuted}
          multiline
          maxLength={500}
          submitBehavior="submit"
          returnKeyType="send"
          onSubmitEditing={onSend}
          accessibilityLabel="Money note"
        />
        {phase !== 'idle' && (
          <View style={[box, styles.live]} accessibilityLiveRegion="polite">
            <View style={[styles.dot, { backgroundColor: c.danger }]} />
            <AppText muted={!liveText} numberOfLines={4} ellipsizeMode="head" style={styles.flex}>
              {liveText ||
                (phase === 'stopping'
                  ? 'Finishing…'
                  : mode === 'hold'
                    ? 'Listening… release to send'
                    : 'Listening… tap the mic or pause to send')}
            </AppText>
          </View>
        )}
      </View>
      <MicButton recorder={recorder} onSend={text.trim() ? onSend : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: CHAT_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1 },
  box: {
    minHeight: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  input: { maxHeight: 120, fontSize: 16 },
  // Covers the text box and grows upwards with the transcript.
  live: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
