import { useState, useRef, useCallback, useEffect } from 'react';
import type { LiveServerMessage } from '@google/genai';
import type { InterpretedAction, ToolCallTrace } from '../types';
import { LiveMicStreamer, LivePcmPlayer, readAnalyserWaveform } from '../services/liveAudio';
import { devanagariToRomanUrdu } from '../utils/urduTransliterate';

export type LiveAgentStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'error';

export interface LiveTranscriptEntry {
  id: string;
  role: 'user' | 'model' | 'system';
  text: string;
  timestamp: string;
}

export interface UseLiveMunshiOptions {
  storeToken: string;
  onServerStateUpdate: (state: any) => void;
  onPendingPreview: (action: InterpretedAction, toolTrace?: ToolCallTrace) => void;
  onActionExecuted: (summary: string, toolTrace?: ToolCallTrace) => void;
  onActionCancelled: () => void;
  onToolTrace?: (trace: ToolCallTrace) => void;
}

export function useLiveMunshi({
  storeToken,
  onServerStateUpdate,
  onPendingPreview,
  onActionExecuted,
  onActionCancelled,
  onToolTrace
}: UseLiveMunshiOptions) {
  const [status, setStatus] = useState<LiveAgentStatus>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<LiveTranscriptEntry[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveModelDraft, setLiveModelDraft] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(Array(10).fill(8));
  const [activeModel, setActiveModel] = useState<string>('gemini-3.8-live');
  const [canReconnect, setCanReconnect] = useState(false);

  const sessionRef = useRef<any>(null);
  const sessionIdRef = useRef<string>('');
  const resumptionHandleRef = useRef<string | undefined>(undefined);
  const micRef = useRef<LiveMicStreamer | null>(null);
  const playerRef = useRef<LivePcmPlayer | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const statusRef = useRef<LiveAgentStatus>('idle');
  const userClosingRef = useRef(false);
  const userDraftRef = useRef('');
  const modelDraftRef = useRef('');
  const handledCallIdsRef = useRef<Set<string>>(new Set());

  const updateStatus = useCallback((next: LiveAgentStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const commitDraft = useCallback((role: 'user' | 'model') => {
    const ref = role === 'user' ? userDraftRef : modelDraftRef;
    const rawText = ref.current.trim();
    if (!rawText) return;
    const text = devanagariToRomanUrdu(rawText);
    ref.current = '';
    if (role === 'user') setLiveUserDraft('');
    else setLiveModelDraft('');

    setTranscripts(prev => [
      ...prev.slice(-24),
      {
        id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role,
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  }, []);

  const stopWaveformLoop = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setAudioLevel(0);
    setWaveformBars(Array(10).fill(8));
  }, []);

  const startWaveformLoop = useCallback(() => {
    stopWaveformLoop();
    const tick = () => {
      const playerAnalyser = playerRef.current?.getAnalyser() || null;
      const micAnalyser = micRef.current?.getAnalyser() || null;
      const activeAnalyser = playerAnalyser || micAnalyser;
      const { level, bars } = readAnalyserWaveform(activeAnalyser, 10);
      setAudioLevel(level);
      setWaveformBars(bars);
      animFrameRef.current = requestAnimationFrame(tick);
    };
    animFrameRef.current = requestAnimationFrame(tick);
  }, [stopWaveformLoop]);

  const cleanupResources = useCallback(() => {
    stopWaveformLoop();
    micRef.current?.stop();
    micRef.current = null;
    playerRef.current?.dispose();
    playerRef.current = null;
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch {
        // ignore
      }
      sessionRef.current = null;
    }
    setIsMuted(false);
  }, [stopWaveformLoop]);

  const executeToolOnBackend = useCallback(
    async (call: { id?: string; name?: string; args?: Record<string, any> }) => {
      const callId = call.id || `call-${Date.now()}`;
      const toolName = call.name || '';
      if (handledCallIdsRef.current.has(callId)) {
        return;
      }
      handledCallIdsRef.current.add(callId);

      updateStatus('processing');

      try {
        const res = await fetch('/api/live/tool', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-store-token': storeToken
          },
          body: JSON.stringify({
            toolName,
            args: call.args || {},
            callId,
            sessionId: sessionIdRef.current
          })
        });
        const data = await res.json();

        if (data.trace) {
          onToolTrace?.(data.trace);
        }

        if (data.lifecycle === 'CONFIRMATION_REQUIRED' && data.preview) {
          onPendingPreview(data.preview, data.trace);
        } else if (data.lifecycle === 'EXECUTED_AND_VERIFIED') {
          if (data.state) {
            onServerStateUpdate(data.state);
          }
          const summary =
            data.toolResponse?.summary ||
            data.toolResponse?.verificationDetail ||
            'Transaction kamiyabi se darj ho gaya!';
          onActionExecuted(summary, data.trace);
        } else if (data.lifecycle === 'CANCELLED') {
          onActionCancelled();
        }

        if (sessionRef.current) {
          sessionRef.current.sendToolResponse({
            functionResponses: [
              {
                id: callId,
                name: toolName,
                response: data.toolResponse || { ok: Boolean(data.ok), error: data.error }
              }
            ]
          });
        }
      } catch {
        if (sessionRef.current) {
          sessionRef.current.sendToolResponse({
            functionResponses: [
              {
                id: callId,
                name: toolName,
                response: {
                  ok: false,
                  error: 'Backend server se rabta nahi ho saka. Barah-e-karam dobara koshish karein.'
                }
              }
            ]
          });
        }
      }
    },
    [
      storeToken,
      updateStatus,
      onToolTrace,
      onPendingPreview,
      onServerStateUpdate,
      onActionExecuted,
      onActionCancelled
    ]
  );

  const handleServerMessage = useCallback(
    (message: LiveServerMessage) => {
      // Session resumption handle for reconnect resilience
      const resumeUpdate = (message as any).sessionResumptionUpdate;
      if (resumeUpdate?.resumable && resumeUpdate?.newHandle) {
        resumptionHandleRef.current = resumeUpdate.newHandle;
      }

      // Server GoAway notice
      if ((message as any).goAway) {
        setCanReconnect(true);
      }

      // Asynchronous tool calls
      if (message.toolCall?.functionCalls && message.toolCall.functionCalls.length > 0) {
        for (const fc of message.toolCall.functionCalls) {
          void executeToolOnBackend(fc);
        }
      }

      const content = message.serverContent;
      if (!content) return;

      // Barge-in / Interruption: immediately stop playback queue
      if (content.interrupted) {
        playerRef.current?.stopAll();
        commitDraft('model');
        if (statusRef.current !== 'idle' && statusRef.current !== 'error') {
          updateStatus('listening');
        }
      }

      // Live Input Transcription (shopkeeper speech — convert any Devanagari to Roman Urdu)
      const interimIn = (content as any).interimInputTranscription?.text;
      if (interimIn) {
        setLiveUserDraft(devanagariToRomanUrdu((userDraftRef.current + ' ' + interimIn).trim()));
      }
      if (content.inputTranscription?.text) {
        const cleanChunk = devanagariToRomanUrdu(content.inputTranscription.text);
        userDraftRef.current = (userDraftRef.current + cleanChunk).trimStart();
        setLiveUserDraft(userDraftRef.current);
        if (statusRef.current === 'listening') {
          updateStatus('processing');
        }
      }

      // Live Output Transcription (Munshi spoken reply)
      if (content.outputTranscription?.text) {
        if (userDraftRef.current.trim()) {
          commitDraft('user');
        }
        const cleanOut = devanagariToRomanUrdu(content.outputTranscription.text);
        modelDraftRef.current = (modelDraftRef.current + cleanOut).trimStart();
        setLiveModelDraft(modelDraftRef.current);
      }

      // Process ALL parts in modelTurn (PCM audio chunks)
      if (content.modelTurn?.parts) {
        if (userDraftRef.current.trim()) {
          commitDraft('user');
        }
        for (const part of content.modelTurn.parts) {
          if (part.inlineData?.data) {
            updateStatus('speaking');
            playerRef.current?.enqueueBase64Pcm24k(part.inlineData.data);
          }
        }
      }

      if (content.turnComplete) {
        commitDraft('user');
        commitDraft('model');
        if (!playerRef.current?.isPlaying() && statusRef.current !== 'idle' && statusRef.current !== 'error') {
          updateStatus('listening');
        }
      }
    },
    [commitDraft, executeToolOnBackend, updateStatus]
  );

  const startConversation = useCallback(async () => {
    if (statusRef.current === 'connecting' || statusRef.current === 'listening' || statusRef.current === 'speaking') {
      return;
    }

    userClosingRef.current = false;
    setErrorMessage(null);
    setCanReconnect(false);
    updateStatus('connecting');

    // 0. Unlock & warm up 24kHz PCM AudioContext synchronously inside user click gesture
    const player = new LivePcmPlayer(isPlaying => {
      if (isPlaying) {
        updateStatus('speaking');
      } else if (statusRef.current === 'speaking') {
        updateStatus('listening');
      }
    });
    player.warmup();
    playerRef.current = player;

    // 1. Acquire microphone FIRST so permission denial fails fast with a clear message
    const mic = new LiveMicStreamer();
    micRef.current = mic;
    try {
      await mic.start(base64Pcm16k => {
        if (sessionRef.current) {
          try {
            sessionRef.current.sendRealtimeInput({
              audio: {
                data: base64Pcm16k,
                mimeType: 'audio/pcm;rate=16000'
              }
            });
          } catch {
            // ignore transient send errors while closing
          }
        }
      });
    } catch (err: any) {
      cleanupResources();
      const isDenied =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        /permission|denied|not allowed/i.test(err?.message || '');
      setErrorMessage(
        isDenied
          ? 'Microphone ki ijazat nahi mili. Browser settings mein mic allow karein, ya neechay likh kar command dein.'
          : err?.message || 'Microphone start nahi ho saka.'
      );
      updateStatus('error');
      return;
    }

    // 2. Request short-lived server-minted ephemeral token (never exposes GEMINI_API_KEY)
    let tokenPayload: any;
    try {
      const res = await fetch('/api/live/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-store-token': storeToken
        }
      });
      tokenPayload = await res.json();
      if (!res.ok || !tokenPayload?.ok || !tokenPayload?.token) {
        throw new Error(tokenPayload?.error || 'Live session token hasil nahi ho saka.');
      }
    } catch (err: any) {
      cleanupResources();
      setErrorMessage(
        err?.message ||
          'Live voice service abhi dastiyab nahi hai. Aap neechay type ya classic voice command use kar sakte hain.'
      );
      setCanReconnect(true);
      updateStatus('error');
      return;
    }

    sessionIdRef.current = tokenPayload.sessionId || `live-${Date.now()}`;
    setActiveModel(tokenPayload.model || 'gemini-3.8-live');

    // 3. Ensure player is ready (already warmed up synchronously in step 0)
    if (!playerRef.current) {
      playerRef.current = player;
    }

    // 4. Connect to Gemini Live API using the ephemeral token (v1alpha)
    try {
      // Keep the large Gemini browser SDK out of the initial dashboard bundle.
      // It is only needed after the merchant explicitly starts Live Baat.
      const { GoogleGenAI, Modality } = await import('@google/genai');
      const ai = new GoogleGenAI({
        apiKey: tokenPayload.token,
        httpOptions: { apiVersion: tokenPayload.apiVersion || 'v1alpha' }
      });

      const session = await ai.live.connect({
        model: tokenPayload.model || 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Orus'
              }
            }
          },
          sessionResumption: resumptionHandleRef.current
            ? { handle: resumptionHandleRef.current }
            : {},
          inputAudioTranscription: {
            languageCodes: ['ur-PK', 'en-PK']
          },
          outputAudioTranscription: {
            languageCodes: ['ur-PK', 'en-PK']
          }
        },
        callbacks: {
          onopen: () => {
            updateStatus('listening');
          },
          onmessage: (msg: LiveServerMessage) => {
            handleServerMessage(msg);
          },
          onerror: (errEvent: any) => {
            if (userClosingRef.current) return;
            cleanupResources();
            setErrorMessage(
              errEvent?.message || 'Live voice connection mein masla aa gaya. Dobara connect karein.'
            );
            setCanReconnect(true);
            updateStatus('error');
          },
          onclose: (closeEvent: any) => {
            if (userClosingRef.current) {
              updateStatus('idle');
              return;
            }
            cleanupResources();
            const reason = closeEvent?.reason ? ` (${closeEvent.reason})` : '';
            setErrorMessage(`Connection band ho gaya${reason}. Reconnect dabayein ya neechay likhein.`);
            setCanReconnect(true);
            updateStatus('error');
          }
        }
      });

      sessionRef.current = session;
      updateStatus('listening');
      startWaveformLoop();
    } catch (err: any) {
      cleanupResources();
      setErrorMessage(
        err?.message ||
          'Gemini Live se connect nahi ho saka. Aap neechay type ya Voice Command istemal kar sakte hain.'
      );
      setCanReconnect(true);
      updateStatus('error');
    }
  }, [storeToken, cleanupResources, handleServerMessage, startWaveformLoop, updateStatus]);

  const stopConversation = useCallback(() => {
    userClosingRef.current = true;
    commitDraft('user');
    commitDraft('model');
    resumptionHandleRef.current = undefined;
    cleanupResources();
    setErrorMessage(null);
    setCanReconnect(false);
    updateStatus('idle');
  }, [cleanupResources, commitDraft, updateStatus]);

  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const next = !prev;
      micRef.current?.setMuted(next);
      if (next && sessionRef.current) {
        try {
          sessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  /**
   * Notify the active Live session when the shopkeeper confirms or cancels a pending
   * transaction via the on-screen ActionPreviewCard buttons so Munshi stays in sync.
   */
  const notifyUiDecision = useCallback((summaryText: string) => {
    if (!sessionRef.current || statusRef.current === 'idle' || statusRef.current === 'error') {
      return;
    }
    try {
      sessionRef.current.sendClientContent({
        turns: [{ role: 'user', parts: [{ text: summaryText }] }],
        turnComplete: true
      });
    } catch {
      // ignore if session already closed
    }
  }, []);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      userClosingRef.current = true;
      cleanupResources();
    };
  }, [cleanupResources]);

  const isActive = status === 'connecting' || status === 'listening' || status === 'processing' || status === 'speaking';

  return {
    status,
    isActive,
    isMuted,
    errorMessage,
    canReconnect,
    transcripts,
    liveUserDraft,
    liveModelDraft,
    audioLevel,
    waveformBars,
    activeModel,
    startConversation,
    stopConversation,
    toggleMute,
    notifyUiDecision,
    clearTranscripts: () => setTranscripts([])
  };
}
