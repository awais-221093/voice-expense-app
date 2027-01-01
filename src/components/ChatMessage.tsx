import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Action, ReplyBubble, bubbleStyle } from '@/components/ReplyBubble';
import { AppText, Chip } from '@/components/ui';
import type { Reply } from '@/features/chat/reply';
import { chooseEdit, requeueCommand } from '@/features/commands/repo';
import type { ChooseReply, Command, EditReply } from '@/features/commands/types';
import { activeCommittees } from '@/features/committees/plan';
import { describeEntry, openInActivity } from '@/features/entries/actions';
import { useEntry } from '@/features/entries/hooks';
import { matchesPatch } from '@/features/entries/patch';
import { patchEntry, setEntriesDeleted } from '@/features/entries/repo';
import type { Entry, EntryPatch } from '@/features/entries/types';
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
  const showEntries = filter && (() => openInActivity(filter));
  const openReply = showEntries
    ? showEntries
    : failed
      ? () => router.push({ pathname: '/entry', params: { commandId: command.id } })
      : live.length === 1
        ? () => openEntry(live[0].id)
        : undefined;

  return (
    <View style={styles.pair}>
      <View style={[bubbleStyle, styles.mine, { backgroundColor: c.primary }]}>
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

/** What the chip on an entry changes: an expense's category, or which committee an instalment is for. */
function useEntryChoice(entry: Entry) {
  const categories = useSettings((s) => s.settings.categories);
  const saved = useSettings((s) => s.settings.committees);
  if (entry.type === 'expense') {
    const current = entry.category ?? 'other';
    return {
      name: 'Category',
      label: current,
      options: categories.map((cat) => ({
        label: cat,
        selected: cat === current,
        patch: { category: cat } as EntryPatch,
      })),
    };
  }
  const committees = activeCommittees(saved);
  if (entry.type !== 'committee' || !committees.length) return null;
  const current = committees.find((k) => k.id === entry.committeeId);
  return {
    name: 'Committee',
    label: current?.name ?? 'which one?',
    options: [
      ...committees.map((k) => ({
        label: k.name,
        selected: k.id === current?.id,
        patch: { committeeId: k.id } as EntryPatch,
      })),
      { label: 'none of these', selected: false, patch: { committeeId: null } as EntryPatch },
    ],
  };
}

/** One saved entry: tap it for the details, or its chip to fix just that. */
function EntryLine({ uid, entry }: { uid: string; entry: Entry }) {
  const c = useTheme();
  const [picking, setPicking] = useState(false);
  const choice = useEntryChoice(entry);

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
          {!choice && <MaterialCommunityIcons name="chevron-right" size={20} color={c.textMuted} />}
        </Pressable>
        {choice && (
          <Chip
            label={`${choice.label} ${picking ? '▴' : '▾'}`}
            onPress={() => setPicking(!picking)}
            accessibilityLabel={`${choice.name}: ${choice.label}`}
            accessibilityHint={picking ? 'Closes the list' : 'Changes it'}
          />
        )}
      </View>
      {picking && choice && (
        <View style={styles.categories}>
          {choice.options.map((o, i) => (
            <Chip
              key={`${i}-${o.label}`}
              label={o.label}
              selected={o.selected}
              onPress={() => {
                if (!o.selected) patchEntry(uid, entry.id, o.patch);
                setPicking(false);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { gap: spacing.sm, paddingVertical: spacing.xs },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: spacing.xs },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: spacing.xs },
  time: { opacity: 0.85 },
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
  actions: { flexDirection: 'row', gap: spacing.lg },
});
