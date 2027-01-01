// Voice notes for the chat: readiness check → recorder → transcript, with every problem reported
// as a notice the chat shows as a reply.
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { createCommand } from '@/features/commands/repo';
import { useSettings } from '@/features/settings/store';
import { checkSpeechReadiness, type SpeechReadiness } from '@/features/speech/readiness';
import { useVoiceRecorder } from '@/features/speech/useVoiceRecorder';
import { log, logOnFail } from '@/lib/debugLog';

/** Why a recording produced no note. Not saved: it's gone once the next note is made. */
export interface Notice {
  title: string;
  line?: string;
}

export type NoteRecorder = ReturnType<typeof useNoteRecorder>;

export function useNoteRecorder({
  onNote,
  onNotice,
}: {
  onNote: (transcript: string, meta: Parameters<typeof createCommand>[2]) => void;
  /** null clears the last notice (a new recording started). */
  onNotice: (notice: Notice | null) => void;
}) {
  const settings = useSettings((s) => s.settings);

  // Readiness is checked ahead of time so pressing the mic starts instantly.
  const [ready, setReady] = useState<SpeechReadiness | null>(null);
  const { sttLocale, allowOnlineSttFallback } = settings;
  useEffect(() => {
    const check = () =>
      checkSpeechReadiness(sttLocale, allowOnlineSttFallback).then(
        setReady,
        logOnFail('speech readiness check'),
      );
    check();
    // Re-check on return from Android settings (permission granted, model downloaded).
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [sttLocale, allowOnlineSttFallback]);

  // Speech setup is deferred to the first mic press: the user shouldn't be interrupted by a
  // permission dialog the moment they log in.
  const openSetup = (problem: string) =>
    router.push({ pathname: '/speech-setup', params: { problem, locale: sttLocale } });

  const recorder = useVoiceRecorder({
    onFinal: (transcript, o) =>
      onNote(transcript, {
        sttEngine: o.onDevice ? 'on-device' : 'online',
        locale: o.locale,
        recordingMode: o.mode,
      }),
    onEmpty: () => onNotice({ title: "Didn't catch that, try again" }),
    onTooShort: () =>
      onNotice({
        title: 'Hold the mic while you speak',
        line: 'Release when you are done. Or switch to Tap to talk in Profile.',
      }),
    // The raw native message is already in the debug log; the notice says what to do.
    onError: (kind) => {
      if (kind === 'permission' || kind === 'model-missing' || kind === 'service')
        return openSetup(kind);
      onNotice(SPEECH_ERROR_COPY[kind]);
    },
  });

  /** Hold mode: true from press to release, so a release during the readiness check is noticed. */
  const held = useRef(false);
  /** True once this press really started the recorder. A ref: a fast tap releases before a re-render. */
  const started = useRef(false);

  async function start(mode = settings.recordingMode) {
    // A press while the last recording is still stopping would reset the recorder before its
    // `end` event arrives, losing that recording's transcript.
    if (recorder.phase !== 'idle') return;
    held.current = true;
    onNotice(null);
    let r = ready;
    if (!r?.ok) {
      // The cached result can be stale (permission just granted on the setup screen, model just
      // downloaded, first check still running), so check again before sending the user there.
      try {
        r = await checkSpeechReadiness(sttLocale, allowOnlineSttFallback);
      } catch (e) {
        log.error('speech readiness check failed', e);
        return onNotice({
          title: "Couldn't start speech recognition",
          line: 'Try again in a moment.',
        });
      }
      setReady(r);
      if (!r.ok) return openSetup(r.problem);
      // The finger lifted while we checked: don't start a hands-free recording; the next press works.
      if (mode === 'hold' && !held.current) return;
    }
    started.current = true;
    recorder.start({
      locale: r.locale,
      onDevice: r.onDevice,
      mode,
      silenceTimeoutSec: settings.silenceTimeoutSec,
    });
  }

  function release() {
    held.current = false;
    // Nothing started (setup screen opened, or still checking): there is nothing to stop.
    if (!started.current) return;
    started.current = false;
    recorder.release();
  }

  return {
    phase: recorder.phase,
    /** Live partial transcript while recording. */
    liveText: recorder.liveText,
    mode: settings.recordingMode,
    start: () => void start(),
    /** Tap-mode recording regardless of the setting (launcher shortcut: no finger is holding). */
    startHandsFree: () => void start('tap'),
    release,
    stop: recorder.stop,
  };
}

const SPEECH_ERROR_COPY: Record<'network' | 'audio' | 'busy' | 'other', Notice> = {
  network: {
    title: 'No internet for speech recognition',
    line: 'Online recognition needs a connection. Type the note instead.',
  },
  audio: {
    title: 'The microphone is in use',
    line: "A call or another app is using it. Try again when it's free.",
  },
  busy: { title: 'Speech service is busy', line: 'Try again in a moment.' },
  other: { title: 'Speech recognition stopped', line: 'Try again, or type the note instead.' },
};
