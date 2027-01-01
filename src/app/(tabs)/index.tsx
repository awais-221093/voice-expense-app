import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  type TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChatInput } from '@/components/ChatInput';
import { ChatMessage } from '@/components/ChatMessage';
import { QuickNotes } from '@/components/QuickNotes';
import { RepeatCard } from '@/components/RepeatCard';
import { Action, ReplyBubble } from '@/components/ReplyBubble';
import { AppText, Chip } from '@/components/ui';
import { entryToAsk } from '@/features/chat/amount';
import { FREQUENT_DAYS, frequentNotes, type QuickNote } from '@/features/chat/frequent';
import {
  NOT_SAVED,
  WAITING_FOR_SPACE,
  askAmount,
  replyTo,
  totalsLine,
} from '@/features/chat/reply';
import { weekSummaries, type WeekSummary } from '@/features/chat/week';
import { useCommandHistory } from '@/features/commands/hooks';
import { createCommand } from '@/features/commands/repo';
import type { Command } from '@/features/commands/types';
import { openInActivity } from '@/features/entries/actions';
import { useEntriesFrom, useEntriesSince } from '@/features/entries/hooks';
import type { Entry } from '@/features/entries/types';
import { useAppLock } from '@/features/lock/appLock';
import { useNoteRecorder, type Notice } from '@/features/recording/useNoteRecorder';
import { addDue, skipDue } from '@/features/repeats/actions';
import { dueNow } from '@/features/repeats/plan';
import { useRepeats } from '@/features/repeats/useRepeats';
import { useNoUsableKey, useSettings } from '@/features/settings/store';
import { useStorage } from '@/features/storage/save';
import { auth } from '@/lib/firebase';
import { haptics } from '@/lib/haptics';
import { useIsOnline } from '@/lib/network';
import { formatDayHeading, localISODate, startOfDay } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { MIN_TOUCH, radius, spacing, useTheme } from '@/theme';

const PAGE = 40;

/** What the chat lists: my notes (with their replies) and the weekly summaries between them. */
type Row = { id: string; at: Date } & (
  { command: Command; week?: undefined } | { week: WeekSummary; command?: undefined }
);

export default function ChatScreen() {
  const uid = auth.currentUser?.uid;
  return uid ? <Chat uid={uid} /> : null;
}

/** The main screen: notes I send (typed or spoken) and the app's replies, like a messenger. */
function Chat({ uid }: { uid: string }) {
  const c = useTheme();
  const online = useIsOnline();
  const now = useNow();
  const noKey = useNoUsableKey();
  const sttLocale = useSettings((s) => s.settings.sttLocale);

  const [max, setMax] = useState(PAGE);
  const history = useCommandHistory(uid, max);
  const storage = useStorage();
  const unsaved = storage.notes.filter((n) => !history.data.some((cmd) => cmd.id === n.id));
  const commands = [...unsaved, ...history.data];
  const oldest = commands.at(-1);
  const results = useEntriesSince(uid, oldest ? startOfDay(oldest.createdAt.toDate()) : null);
  const byCommand = groupByCommand(results.data);
  const monthlyBudget = useSettings((s) => s.settings.monthlyBudget);
  // Covers this month's totals, the habits behind the quick buttons, and the weekly summaries.
  const recentFrom = daysAgo(now, FREQUENT_DAYS);
  const recent = useEntriesFrom(uid, recentFrom);
  // Older replies stay short: their totals would be out of date.
  const newestExpense = commands.find((cmd) =>
    byCommand.get(cmd.id)?.some((e) => !e.deleted && e.type === 'expense' && e.amount !== null),
  );
  const replyFor = (cmd: Command) => {
    if (unsaved.includes(cmd)) return NOT_SAVED;
    if (storage.level === 'full' && cmd.status === 'pending') return WAITING_FOR_SPACE;
    return replyTo(cmd, byCommand.get(cmd.id) ?? [], online, now);
  };
  const loading = history.loading || (commands.length > 0 && results.loading);

  const rows: Row[] = commands.map((command) => ({
    id: command.id,
    at: command.createdAt.toDate(),
    command,
  }));
  if (oldest && !recent.loading) {
    for (const week of weekSummaries(recent.data, recentFrom, now))
      // Older ones show once the notes around them are loaded.
      if (week.at >= oldest.createdAt.toDate()) rows.push({ id: week.id, at: week.at, week });
    rows.sort((a, b) => b.at.getTime() - a.at.getTime());
  }

  const [text, setText] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  /** The note just sent: its outcome gets a haptic and is read out by TalkBack. */
  const [sentId, setSentId] = useState<string | null>(null);
  /** Chosen with "Add amount" on an older reply; otherwise the newest reply's question is asked. */
  const [askedId, setAskedId] = useState<string | null>(null);
  const [skippedId, setSkippedId] = useState<string | null>(null);
  const asked =
    results.data.find((e) => e.id === askedId && !e.deleted && e.amount === null) ??
    entryToAsk(commands, results.data);
  const target = asked?.id === skippedId ? undefined : asked;
  const list = useRef<FlatList<Row>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  function send(
    note: string,
    meta: Parameters<typeof createCommand>[2],
    extra: Parameters<typeof createCommand>[3] = { replyTo: target?.id ?? null },
  ) {
    setNotice(null);
    setSentId(createCommand(uid, note, meta, extra));
    setAskedId(null);
    if (commands.length) list.current?.scrollToOffset({ offset: 0, animated: true });
  }

  const typedMeta = {
    sttEngine: 'typed',
    locale: sttLocale,
    recordingMode: 'typed',
  } as const;

  function sendTyped() {
    const note = text.trim();
    if (!note) return;
    setText('');
    send(note, typedMeta);
  }

  const { repeats, paid } = useRepeats(uid, now);
  const due = dueNow(repeats, now, paid);

  function sendQuick({ label, preset }: QuickNote) {
    send(label, typedMeta, { preset });
  }

  const recorder = useNoteRecorder({ onNote: send, onNotice: setNotice });
  const { phase, stop, startHandsFree } = recorder;

  // Leaving the chat finishes a tap-mode recording: never listen where the user can't see it.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused && phase === 'listening') stop();
  }, [focused, phase, stop]);

  // Launcher shortcut → /record → here with ?record=1. Never listen behind the app lock.
  // "Type a note instead" and the examples on Overview → here with ?type=1 (and maybe a draft).
  const { record, type, draft } = useLocalSearchParams<{
    record?: string;
    type?: string;
    draft?: string;
  }>();
  const locked = useAppLock((s) => s.locked || !s.loaded);
  useEffect(() => {
    if (record !== '1' || locked) return;
    router.setParams({ record: undefined });
    startHandsFree();
  }, [record, locked, startHandsFree]);
  useEffect(() => {
    if (type !== '1' || locked) return;
    router.setParams({ type: undefined, draft: undefined });
    // Next frame: the keyboard only opens once this screen is the one in front.
    requestAnimationFrame(() => {
      if (draft) setText(draft);
      input.current?.focus();
    });
  }, [type, draft, locked]);

  const sent = commands.find((cmd) => cmd.id === sentId);
  const sentState = sent && replyFor(sent).state;
  useEffect(() => {
    if (sentState === 'saved') haptics.success();
    else if (sentState && sentState !== 'pending') haptics.warning();
  }, [sentId, sentState]);

  const noticeBubble = notice ? (
    <View style={styles.notice}>
      <ReplyBubble announce reply={{ state: 'failed', title: notice.title, detail: notice.line }} />
    </View>
  ) : undefined;

  return (
    // Edge-to-edge Android doesn't resize the window for the keyboard; the padding does it.
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.flex, { backgroundColor: c.background }]}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <AppText variant="title" accessibilityRole="header">
            Voice Expense
          </AppText>
          {!online && <Chip label="Offline — will sync" color={c.review} />}
        </View>
        {noKey && (
          // Without a key every note fails; say so before the first one is sent.
          <Pressable
            onPress={() => router.navigate('/profile')}
            accessibilityRole="button"
            accessibilityHint="Opens Profile"
            style={[styles.banner, { backgroundColor: c.surface, borderColor: c.review }]}>
            <MaterialCommunityIcons name="key-alert-outline" size={24} color={c.review} />
            <AppText style={styles.flex}>
              Add an API key in Profile so notes can be understood.
            </AppText>
            <MaterialCommunityIcons name="chevron-right" size={24} color={c.textMuted} />
          </Pressable>
        )}

        {commands.length > 0 && !loading ? (
          <FlatList
            ref={list}
            inverted
            data={rows}
            keyExtractor={(row) => row.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            onEndReached={() => commands.length >= max && setMax(max + PAGE)}
            onEndReachedThreshold={0.5}
            // Inverted: the "header" is at the bottom, right above the input.
            ListHeaderComponent={noticeBubble}
            renderItem={({ item: row, index }) => {
              const older = rows[index + 1]?.at;
              const day = (!older || localISODate(older) !== localISODate(row.at)) && (
                <View style={styles.day}>
                  <Chip label={formatDayHeading(row.at, now)} />
                </View>
              );
              if (row.week)
                return (
                  <View>
                    {day}
                    <WeekCard week={row.week} />
                  </View>
                );
              const item = row.command;
              const entries = byCommand.get(item.id) ?? [];
              const missing = entries.find((e) => !e.deleted && e.amount === null);
              return (
                <View>
                  {day}
                  <ChatMessage
                    uid={uid}
                    command={item}
                    entries={entries}
                    reply={replyFor(item)}
                    totals={
                      item === newestExpense && !recent.loading
                        ? totalsLine(recent.data, monthlyBudget, now)
                        : undefined
                    }
                    onAddAmount={
                      missing && missing.id !== target?.id
                        ? () => {
                            setAskedId(missing.id);
                            setSkippedId(null);
                            input.current?.focus();
                          }
                        : undefined
                    }
                    announce={item.id === sentId}
                  />
                </View>
              );
            }}
          />
        ) : (
          <View style={styles.empty}>
            <View style={styles.center}>
              {loading ? (
                <ActivityIndicator color={c.primary} />
              ) : (
                <AppText muted style={styles.hint}>
                  {history.error ??
                    `Type an expense, or ${recorder.mode} the mic and say it.\ne.g. “100 for eggs from salary”\n\nOr ask: “How much did I spend this week?”`}
                </AppText>
              )}
            </View>
            {noticeBubble}
          </View>
        )}

        {/* One thing at a time above the text box: a question, then what is due, then the buttons. */}
        {!text &&
          !target &&
          phase === 'idle' &&
          (due ? (
            <RepeatCard
              due={due}
              now={now}
              onAdd={() => setSentId(addDue(uid, due))}
              onChange={() =>
                router.push({
                  pathname: '/entry',
                  params: { repeatId: due.repeat.id, day: due.day },
                })
              }
              onSkip={() => skipDue(due)}
            />
          ) : (
            <QuickNotes notes={frequentNotes(recent.data)} onSend={sendQuick} />
          ))}
        <ChatInput
          ref={input}
          text={text}
          onChangeText={setText}
          onSend={sendTyped}
          recorder={recorder}
          asking={
            target && {
              question: askAmount(target),
              onCancel: () => {
                setAskedId(null);
                setSkippedId(target.id);
              },
            }
          }
        />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

/** Sunday's summary, as a message from the app. */
function WeekCard({ week }: { week: WeekSummary }) {
  const open = () => openInActivity(week.filter);
  return (
    <View style={styles.notice}>
      <ReplyBubble
        reply={{ state: 'answer', title: week.title, detail: week.detail }}
        onPress={open}
        hint="Shows these entries">
        {week.lines.map((l) => (
          <AppText key={l}>{l}</AppText>
        ))}
        <Action title="Show entries" onPress={open} />
      </ReplyBubble>
    </View>
  );
}

const daysAgo = (now: Date, days: number) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);

function groupByCommand(entries: Entry[]): Map<string, Entry[]> {
  const map = new Map<string, Entry[]>();
  // By id, so the lines keep the order they were said in (`${commandId}_${index}`).
  for (const e of [...entries].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!e.commandId) continue; // salary and "add again" entries have no note
    const group = map.get(e.commandId);
    if (group) group.push(e);
    else map.set(e.commandId, [e]);
  }
  return map;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    minHeight: MIN_TOUCH + spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  banner: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    margin: spacing.md,
    marginBottom: 0,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  list: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  day: { alignItems: 'center', paddingVertical: spacing.md },
  notice: { paddingVertical: spacing.xs },
  empty: { flex: 1, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hint: { textAlign: 'center' },
});
