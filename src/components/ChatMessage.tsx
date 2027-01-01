import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Chip } from '@/components/ui';
import type { Reply } from '@/features/chat/reply';
import { chooseEdit, requeueCommand } from '@/features/commands/repo';
import type { ChooseReply, Command, EditReply } from '@/features/commands/types';
import { describeEntry } from '@/features/entries/actions';
import { useEntry } from '@/features/entries/hooks';
import { matchesPatch } from '@/features/entries/patch';
import { patchEntry, setEntriesDeleted } from '@/features/entries/repo';
import type { Entry } from '@/features/entries/types';
import type { EntryFilter } from '@/features/llm/assistant';
import { useSettings } from '@/features/settings/store';
import { formatDayHeading, formatTime } from '@/lib/time';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

const openEntry = (id: string) => router.push({ pathname: '/entry', params: { id } });

/** One note (right, mine) and the app's reply to it (left). */
export function ChatMessage({
  uid,
  command,
  entries,
  reply,
  totals,
  onAddAmount,
  announce,
}: {
  uid: string;
  command: Command;
  entries: Entry[];
  reply: Reply;
  /** Today and this month so far; only on the newest expense, where it is still true. */
  totals?: string;
  /** Answer the reply's "How much?"; not set while the input is already asking it. */
  onAddAmount?: () => void;
  /** The note just sent: TalkBack reads its reply as it changes. */
  announce: boolean;
}) {
  const c = useTheme();
  const typed = command.meta.sttEngine === 'typed';
  const live = entries.filter((e) => !e.deleted);
  const failed = reply.state === 'failed';
  const filter = command.reply?.kind === 'answer' ? command.reply.filter : null;
  const showEntries =
    filter &&
    (() =>
      router.navigate({ pathname: '/activity', params: { ...noNulls(filter), month: undefined } }));
  const openReply = showEntries
    ? showEntries
    : failed
      ? () => router.push({ pathname: '/entry', params: { commandId: command.id } })
      : live.length === 1
        ? () => openEntry(live[0].id)
        : undefined;

  return (
    <View style={styles.pair}>
      <View style={[styles.bubble, styles.mine, { backgroundColor: c.primary }]}>
        <AppText color={c.primaryText}>{command.transcript}</AppText>
        <View style={styles.meta}>
          {!typed && <MaterialCommunityIcons name="microphone" size={13} color={c.primaryText} />}
          <AppText variant="small" color={c.primaryText} style={styles.time}>
            {formatTime(command.createdAt.toDate())}
          </AppText>
        </View>
      </View>

      <ReplyBubble
        reply={reply}
        onPress={openReply}
        hint={
          filter
            ? 'Shows these entries'
            : failed
              ? 'Opens a form to add it yourself'
              : 'Opens the details'
        }
        announce={announce}>
        {entries.map((e) =>
          e.deleted ? (
            <View key={e.id} style={styles.line}>
              <AppText muted style={[styles.flex, styles.deleted]}>
                {describeEntry(e)}
              </AppText>
              <Action title="Restore" onPress={() => setEntriesDeleted(uid, [e.id], false)} />
            </View>
          ) : (
            <EntryLine key={e.id} uid={uid} entry={e} />
          ),
        )}
        {/* One tap added it, so one tap takes it back. */}
        {announce && command.preset && live.length > 0 && (
          <Action
            title="Undo"
            onPress={() =>
              setEntriesDeleted(
                uid,
                live.map((e) => e.id),
                true,
              )
            }
          />
        )}
        {command.reply?.kind === 'edit' && <EditedEntry uid={uid} edit={command.reply} />}
        {command.reply?.kind === 'choose' &&
          command.reply.options.map((o) => (
            <Choice key={o.entryId} uid={uid} commandId={command.id} option={o} />
          ))}
        {reply.lines?.map((l) => (
          <AppText key={l}>{l}</AppText>
        ))}
        {showEntries && <Action title="Show entries" onPress={showEntries} />}
        {reply.state === 'ask' && onAddAmount && (
          <Action title="Add amount" onPress={onAddAmount} />
        )}
        {totals && (
          <AppText variant="small" muted>
            {totals}
          </AppText>
        )}
        {failed && (
          <View style={styles.actions}>
            <Action title="Retry" onPress={() => requeueCommand(uid, command.id)} />
            {reply.setupProblem && (
              <Action title="Open Profile" onPress={() => router.navigate('/profile')} />
            )}
          </View>
        )}
      </ReplyBubble>
    </View>
  );
}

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
        styles.bubble,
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

/** Route params: every filter field is named, so an older link's values never linger. */
const noNulls = (f: EntryFilter) =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v ?? undefined]));

/** The entry a message changed, as it is now, with Undo while that change is still in place. */
function EditedEntry({ uid, edit }: { uid: string; edit: EditReply }) {
  const [entry] = useEntry(uid, edit.entryId).data;
  if (!entry) return null;
  return (
    <>
      {entry.deleted ? (
        <AppText muted style={styles.deleted}>
          {describeEntry(entry)}
        </AppText>
      ) : (
        <EntryLine uid={uid} entry={entry} />
      )}
      {matchesPatch(entry, edit.after) ? (
        <Action title="Undo" onPress={() => patchEntry(uid, entry.id, edit.before)} />
      ) : (
        matchesPatch(entry, edit.before) && (
          <AppText variant="small" muted>
            Undone
          </AppText>
        )
      )}
    </>
  );
}

/** One of several entries a correction could mean. */
function Choice({
  uid,
  commandId,
  option,
}: {
  uid: string;
  commandId: string;
  option: ChooseReply['options'][number];
}) {
  const c = useTheme();
  const [entry] = useEntry(uid, option.entryId).data;
  if (!entry || entry.deleted) return null;
  return (
    <Pressable
      onPress={() => chooseEdit(uid, commandId, entry, option.after)}
      accessibilityRole="button"
      accessibilityHint={option.after.deleted ? 'Deletes this one' : 'Changes this one'}
      style={[styles.choice, { borderColor: c.border }]}>
      <AppText color={c.primary}>
        {describeEntry(entry)} · {formatDayHeading(entry.spentAt.toDate())}
      </AppText>
    </Pressable>
  );
}

/** One saved entry: tap it for the details, or its category chip to fix just that. */
function EntryLine({ uid, entry }: { uid: string; entry: Entry }) {
  const c = useTheme();
  const categories = useSettings((s) => s.settings.categories);
  const [picking, setPicking] = useState(false);
  const category = entry.category ?? 'other';

  return (
    <View>
      <View style={styles.line}>
        <Pressable
          onPress={() => openEntry(entry.id)}
          accessibilityRole="button"
          accessibilityHint="Opens the details"
          hitSlop={{ top: 8, bottom: 8 }}
          style={[styles.line, styles.flex]}>
          <AppText style={styles.flex}>{describeEntry(entry)}</AppText>
          {/* Categories only count for expenses. */}
          {entry.type !== 'expense' && (
            <MaterialCommunityIcons name="chevron-right" size={20} color={c.textMuted} />
          )}
        </Pressable>
        {entry.type === 'expense' && (
          <Chip
            label={`${category} ${picking ? '▴' : '▾'}`}
            onPress={() => setPicking(!picking)}
            accessibilityLabel={`Category: ${category}`}
            accessibilityHint={picking ? 'Closes the list' : 'Change the category'}
          />
        )}
      </View>
      {picking && (
        <View style={styles.categories}>
          {categories.map((cat) => (
            <Chip
              key={cat}
              label={cat}
              selected={cat === category}
              onPress={() => {
                if (cat !== category) patchEntry(uid, entry.id, { category: cat });
                setPicking(false);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function Action({ title, onPress }: { title: string; onPress: () => void }) {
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
  pair: { gap: spacing.sm, paddingVertical: spacing.xs },
  bubble: {
    maxWidth: '85%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    gap: spacing.xs,
  },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: spacing.xs },
  theirs: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
  },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: spacing.xs },
  time: { opacity: 0.85 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  categories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  choice: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  deleted: { textDecorationLine: 'line-through' },
  flex: { flexShrink: 1, flexGrow: 1 },
  shrink: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: spacing.lg },
  action: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center' },
});
