import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Send,
  ShoppingCart,
  Handshake,
  Package,
  BookOpen,
  AlertCircle,
  Square,
  PhoneOff,
  RefreshCw,
  Radio,
  Volume2,
  Loader2
} from 'lucide-react';
import type { LiveAgentStatus, LiveTranscriptEntry } from '../hooks/useLiveMunshi';
import { devanagariToRomanUrdu } from '../utils/urduTransliterate';

interface LiveVoiceProps {
  status: LiveAgentStatus;
  isActive: boolean;
  isMuted: boolean;
  errorMessage: string | null;
  canReconnect: boolean;
  transcripts: LiveTranscriptEntry[];
  liveUserDraft: string;
  liveModelDraft: string;
  audioLevel: number;
  waveformBars: number[];
  onStart: () => void;
  onStop: () => void;
  onToggleMute: () => void;
}

interface MunshiHeroProps {
  isRecording: boolean;
  onMicClick: () => void;
  onStopRecording: () => void;
  transcript: string;
  audioLevel: number;
  waveformBars: number[];
  permissionError: string | null;
  onSubmitText: (text: string) => void;
  onQuickAction: (actionType: 'sale' | 'udhaar' | 'stock' | 'khata') => void;
  language?: 'en' | 'ur';
  liveVoice?: LiveVoiceProps;
}

export const MunshiHero: React.FC<MunshiHeroProps> = ({
  isRecording,
  onMicClick,
  onStopRecording,
  transcript,
  audioLevel,
  waveformBars,
  permissionError,
  onSubmitText,
  onQuickAction,
  language = 'en',
  liveVoice
}) => {
  const [inputText, setInputText] = useState('');
  const [voiceMode, setVoiceMode] = useState<'live' | 'command'>('live');
  const [showFullTranscript, setShowFullTranscript] = useState(false);
  const transcriptBoxRef = useRef<HTMLDivElement | null>(null);
  const isUrdu = language === 'ur';

  useEffect(() => {
    if (transcript && isRecording) setInputText(transcript);
  }, [transcript, isRecording]);

  useEffect(() => {
    if (transcriptBoxRef.current) {
      transcriptBoxRef.current.scrollTop = transcriptBoxRef.current.scrollHeight;
    }
  }, [liveVoice?.transcripts, liveVoice?.liveUserDraft, liveVoice?.liveModelDraft]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputText.trim()) {
      onSubmitText(inputText.trim());
      setInputText('');
    }
  };

  const isLiveMode = voiceMode === 'live' && Boolean(liveVoice);

  const getLiveStatusLabel = (st: LiveAgentStatus): string => {
    switch (st) {
      case 'connecting':
        return isUrdu ? 'منشی کنیکٹ ہو رہا ہے...' : 'Munshi connect ho raha hai...';
      case 'listening':
        return liveVoice?.isMuted
          ? isUrdu
            ? 'مائیک میوٹ ہے'
            : 'Mic muted — Unmute karein'
          : isUrdu
            ? 'منشی سن رہا ہے...'
            : 'Munshi sun raha hai...';
      case 'processing':
        return isUrdu ? 'آپ کی بات سمجھ رہا ہوں...' : 'Aapki baat samajh raha hoon...';
      case 'speaking':
        return isUrdu ? 'منشی جواب دے رہا ہے...' : 'Munshi jawab de raha hai...';
      case 'error':
        return isUrdu ? 'کنکشن میں مسئلہ' : 'Connection error — Dobara koshish karein';
      case 'idle':
      default:
        return isUrdu ? 'منشی سے بات کریں' : 'Munshi se baat karein';
    }
  };

  const getConnectionBadge = (st: LiveAgentStatus) => {
    switch (st) {
      case 'connecting':
        return {
          dot: 'bg-amber-400 animate-pulse',
          text: isUrdu ? 'کنیکٹ ہو رہا ہے' : 'Connecting',
          cls: 'text-amber-300 bg-amber-500/10 border-amber-500/25'
        };
      case 'listening':
        return {
          dot: 'bg-emerald-400 animate-pulse',
          text: isUrdu ? 'لائیو • سن رہا ہے' : 'Live • Listening',
          cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
        };
      case 'processing':
        return {
          dot: 'bg-sky-400 animate-pulse',
          text: isUrdu ? 'سمجھ رہا ہے' : 'Processing',
          cls: 'text-sky-300 bg-sky-500/15 border-sky-500/30'
        };
      case 'speaking':
        return {
          dot: 'bg-emerald-300 animate-ping',
          text: isUrdu ? 'جواب دے رہا ہے' : 'Speaking',
          cls: 'text-emerald-200 bg-emerald-500/20 border-emerald-400/40'
        };
      case 'error':
        return {
          dot: 'bg-red-400',
          text: isUrdu ? 'منقطع' : 'Disconnected',
          cls: 'text-red-300 bg-red-500/10 border-red-500/25'
        };
      case 'idle':
      default:
        return {
          dot: 'bg-emerald-400/60',
          text: isUrdu ? 'تیار' : 'Ready',
          cls: 'text-gray-400 bg-[#0d1a14] border-[#1a3a2a]'
        };
    }
  };

  const activeAudioLevel = isLiveMode ? liveVoice!.audioLevel : audioLevel;
  const activeWaveform = isLiveMode ? liveVoice!.waveformBars : waveformBars;
  const badge = liveVoice ? getConnectionBadge(liveVoice.status) : null;

  const hasLiveTranscript =
    Boolean(liveVoice) &&
    (liveVoice!.transcripts.length > 0 || Boolean(liveVoice!.liveUserDraft) || Boolean(liveVoice!.liveModelDraft));

  return (
    <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[#1a3a2a] bg-gradient-to-b from-[#0d1a14] via-[#111f18] to-[#0d1a14] p-4 sm:p-6 pb-5 sm:pb-7 shadow-lg mosque-bg mb-5 transition-all">
      {/* Top Row: AI Munshi Badge + Connection Indicator + Mode Switch */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-semibold text-emerald-400">AI Munshi</span>
          </div>

          {isLiveMode && badge && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
              <span>{badge.text}</span>
            </span>
          )}
        </div>

        {/* Preserve both Live Conversation and Classic Voice Command */}
        {liveVoice && (
          <div className="inline-flex items-center bg-[#0a140f] border border-[#1a3a2a] rounded-full p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                if (isRecording) onStopRecording();
                setVoiceMode('live');
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition ${
                voiceMode === 'live'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              <Radio className="w-3 h-3" />
              <span>{isUrdu ? 'لائیو بات' : 'Live Baat'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (liveVoice.isActive) liveVoice.onStop();
                setVoiceMode('command');
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition ${
                voiceMode === 'command'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              <Mic className="w-3 h-3" />
              <span>{isUrdu ? 'وائس کمانڈ' : 'Voice Cmd'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Watermark logo */}
      <div className="absolute top-12 right-6 opacity-10 pointer-events-none">
        <svg className="w-20 h-20" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M8 12L20 5L32 12V28L20 35L8 28V12Z" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 15V26M13 15L20 23L27 15M27 15V26" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      <div className="text-center mb-5">
        <h2 className="text-2xl font-bold text-white tracking-tight">
          {isUrdu ? 'السلام علیکم!' : 'Assalam-o-Alaikum!'}
        </h2>
        <p className="text-lg font-medium text-emerald-300/70 mt-0.5">
          {isUrdu ? 'آج کیا کام ہے؟' : 'Aaj kya kaam hai?'}
        </p>
      </div>

      {/* Center Voice Interaction */}
      {isLiveMode && liveVoice ? (
        <div className="flex flex-col items-center justify-center my-3">
          <div className="relative flex items-center justify-center mb-3">
            <div
              className={`absolute rounded-full transition-all duration-300 ${
                liveVoice.isActive
                  ? liveVoice.status === 'speaking'
                    ? 'w-32 h-32 bg-emerald-400/20 animate-ping opacity-50'
                    : 'w-32 h-32 bg-emerald-400/10 animate-ping opacity-40'
                  : 'w-28 h-28 bg-emerald-400/5'
              }`}
            />
            <div
              className={`absolute rounded-full transition-all duration-150 ${
                liveVoice.isActive ? 'w-28 h-28 bg-emerald-400/15' : 'w-24 h-24 bg-emerald-400/5'
              }`}
              style={{
                transform: liveVoice.isActive ? `scale(${1 + activeAudioLevel / 180})` : 'scale(1)'
              }}
            />

            <button
              type="button"
              onClick={liveVoice.isActive ? liveVoice.onStop : liveVoice.onStart}
              disabled={liveVoice.status === 'connecting'}
              className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center shadow-md transition-all duration-200 active:scale-95 ${
                liveVoice.status === 'connecting'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40 cursor-wait'
                  : liveVoice.status === 'speaking'
                    ? 'bg-emerald-500 text-[#052315] shadow-[0_0_28px_rgba(16,185,129,0.5)] ring-4 ring-emerald-400/30'
                    : liveVoice.isActive
                      ? 'bg-emerald-500/25 text-emerald-300 neon-glow border-2 border-emerald-400'
                      : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 neon-glow border border-emerald-500/30'
              }`}
              aria-label={liveVoice.isActive ? 'End live Urdu conversation' : 'Start live Urdu conversation'}
            >
              {liveVoice.status === 'connecting' ? (
                <Loader2 className="w-8 h-8 animate-spin text-amber-300" />
              ) : liveVoice.status === 'speaking' ? (
                <Volume2 className="w-9 h-9 stroke-[2.2]" />
              ) : liveVoice.isActive && liveVoice.isMuted ? (
                <MicOff className="w-8 h-8 text-amber-300 stroke-[2.2]" />
              ) : (
                <Mic className="w-9 h-9 text-emerald-400 stroke-[2.2]" />
              )}
            </button>
          </div>

          {/* Primary Status / Start Pill */}
          <button
            type="button"
            onClick={liveVoice.isActive ? undefined : liveVoice.onStart}
            className={`px-5 py-1.5 rounded-full text-xs font-semibold shadow-sm transition ${
              liveVoice.status === 'speaking'
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                : liveVoice.status === 'processing'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/30'
                  : liveVoice.status === 'connecting'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                    : liveVoice.status === 'error'
                      ? 'bg-red-500/20 text-red-300 border border-red-400/30 hover:bg-red-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/30 active:scale-95'
            }`}
          >
            {getLiveStatusLabel(liveVoice.status)}
          </button>

          {/* Active Live Controls: Real Waveform + Mute/Unmute + End Conversation */}
          {liveVoice.isActive && (
            <div className="mt-3.5 flex flex-col items-center gap-2.5 w-full max-w-xl animate-in fade-in zoom-in-95 duration-150">
              {/* Real Audio-Driven Waveform */}
              <div className="flex items-center gap-1.5 h-9 px-4 py-1 bg-[#0d1a14]/90 backdrop-blur rounded-full border border-emerald-500/25 shadow-sm">
                <span
                  className={`w-2 h-2 rounded-full mr-1 ${
                    liveVoice.isMuted
                      ? 'bg-amber-400'
                      : liveVoice.status === 'speaking'
                        ? 'bg-emerald-300 animate-ping'
                        : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                {activeWaveform.map((height, i) => (
                  <div
                    key={i}
                    className={`w-1 rounded-full transition-all duration-75 ${
                      liveVoice.isMuted
                        ? 'bg-amber-400/40'
                        : liveVoice.status === 'speaking'
                          ? 'bg-emerald-300'
                          : 'bg-emerald-400'
                    }`}
                    style={{ height: `${Math.min(28, Math.max(5, Math.round(height * 0.65)))}px` }}
                  />
                ))}
              </div>

              {/* Mute / Unmute & End Conversation Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={liveVoice.onToggleMute}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition active:scale-95 ${
                    liveVoice.isMuted
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/35 hover:bg-amber-500/30'
                      : 'bg-[#0d1a14] text-gray-200 border-[#1a3a2a] hover:bg-[#162b1f]'
                  }`}
                >
                  {liveVoice.isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
                  <span>
                    {liveVoice.isMuted
                      ? isUrdu
                        ? 'ان میوٹ کریں'
                        : 'Unmute Mic'
                      : isUrdu
                        ? 'میوٹ کریں'
                        : 'Mute Mic'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={liveVoice.onStop}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 transition active:scale-95"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>{isUrdu ? 'بات ختم کریں' : 'End Conversation'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Error & Reconnect Banner */}
          {liveVoice.errorMessage && (
            <div className="mt-3 flex flex-col sm:flex-row items-center gap-2.5 px-4 py-2.5 bg-red-500/10 border border-red-500/25 text-red-300 text-xs rounded-2xl max-w-xl text-center sm:text-left">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span className="flex-1">{liveVoice.errorMessage}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={liveVoice.onStart}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-semibold transition"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{liveVoice.canReconnect ? (isUrdu ? 'دوبارہ جوڑیں' : 'Reconnect') : isUrdu ? 'دوبارہ کوشش' : 'Retry'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceMode('command')}
                  className="px-2.5 py-1 rounded-lg bg-[#0d1a14] hover:bg-[#162b1f] text-gray-300 border border-[#1a3a2a] font-semibold transition"
                >
                  {isUrdu ? 'وائس کمانڈ' : 'Voice Cmd'}
                </button>
              </div>
            </div>
          )}

          {/* Live Urdu Caption (Clean by default; uncluttered, minimal floating subtitle) */}
          {hasLiveTranscript && (() => {
            const latestEntry = liveVoice.transcripts[liveVoice.transcripts.length - 1];
            const rawCaption =
              liveVoice.liveModelDraft ||
              liveVoice.liveUserDraft ||
              latestEntry?.text ||
              '';
            const activeCaptionText = devanagariToRomanUrdu(rawCaption);
            const activeSpeaker = liveVoice.liveModelDraft
              ? 'Munshi.ai'
              : liveVoice.liveUserDraft
              ? isUrdu ? 'آپ' : 'Aap'
              : latestEntry?.role === 'user'
              ? isUrdu ? 'آپ' : 'Aap'
              : 'Munshi.ai';

            return (
              <div className="mt-3 w-full max-w-lg flex flex-col items-center gap-1.5">
                {activeCaptionText && !showFullTranscript && (
                  <div className="w-full px-3.5 py-2 rounded-xl bg-[#0a140f]/90 border border-emerald-500/20 shadow-lg text-xs flex items-center justify-center gap-2 backdrop-blur-sm">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 shrink-0">
                      {activeSpeaker}:
                    </span>
                    <span dir="auto" className="text-gray-100 leading-snug line-clamp-2 text-center">
                      {activeCaptionText}
                    </span>
                  </div>
                )}

                {liveVoice.transcripts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowFullTranscript(prev => !prev)}
                    className="text-[10px] font-medium text-emerald-400/70 hover:text-emerald-300 transition px-2 py-0.5 rounded"
                  >
                    {showFullTranscript
                      ? isUrdu ? 'چیٹ چھپائیں' : 'Hide Chat'
                      : isUrdu ? `گفتگو دیکھیں (${liveVoice.transcripts.length})` : `Show Chat (${liveVoice.transcripts.length})`}
                  </button>
                )}

                {showFullTranscript && (
                  <div
                    ref={transcriptBoxRef}
                    className="w-full max-h-36 overflow-y-auto rounded-xl bg-[#09130e]/95 border border-[#1a3a2a] p-2.5 space-y-1 text-xs backdrop-blur-md"
                  >
                    {liveVoice.transcripts.slice(-6).map(entry => {
                      const cleanText = devanagariToRomanUrdu(entry.text);
                      return (
                        <div
                          key={entry.id}
                          className={`flex items-start gap-1.5 ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`px-2.5 py-1 rounded-lg max-w-[85%] leading-relaxed ${
                              entry.role === 'user'
                                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/25'
                                : 'bg-[#111f18] text-gray-200 border border-[#1a3a2a]'
                            }`}
                          >
                            <span className="text-[9px] font-bold uppercase tracking-wide opacity-60 block">
                              {entry.role === 'user' ? (isUrdu ? 'آپ' : 'Aap') : 'Munshi.ai'}
                            </span>
                            <span dir="auto">{cleanText}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      ) : (
        /* Classic Single-Turn Voice Command Mode (100% preserved) */
        <div className="flex flex-col items-center justify-center my-4">
          <div className="relative flex items-center justify-center mb-3">
            <div
              className={`absolute rounded-full transition-all duration-300 ${
                isRecording ? 'w-32 h-32 bg-emerald-400/10 animate-ping opacity-60' : 'w-28 h-28 bg-emerald-400/5'
              }`}
            />
            <div
              className={`absolute rounded-full transition-all duration-300 ${
                isRecording ? 'w-28 h-28 bg-emerald-400/15' : 'w-24 h-24 bg-emerald-400/5'
              }`}
              style={{ transform: isRecording ? `scale(${1 + audioLevel / 200})` : 'scale(1)' }}
            />

            <button
              type="button"
              onClick={isRecording ? onStopRecording : onMicClick}
              className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center shadow-md transition-all duration-200 active:scale-95 ${
                isRecording
                  ? 'bg-red-500 text-white shadow-red-900/30 ring-4 ring-red-500/30'
                  : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 neon-glow border border-emerald-500/30'
              }`}
              aria-label={isRecording ? 'Recording active - click to stop' : 'Start speaking'}
            >
              {isRecording ? (
                <Square className="w-8 h-8 fill-current text-white animate-pulse" />
              ) : (
                <Mic className="w-9 h-9 text-emerald-400 stroke-[2.2]" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={isRecording ? onStopRecording : onMicClick}
            className={`px-5 py-1.5 rounded-full text-xs font-semibold shadow-sm transition active:scale-95 ${
              isRecording
                ? 'bg-red-500 text-white animate-pulse'
                : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/30'
            }`}
          >
            {isRecording
              ? isUrdu
                ? 'سن رہا ہوں... روکنے کے لیے دبائیں'
                : 'Sun raha hoon... Stop karein'
              : isUrdu
                ? 'بول کر بتائیں'
                : 'Bol kar batayein'}
          </button>

          {isRecording && (
            <div className="mt-4 flex flex-col items-center animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center gap-1.5 h-10 px-4 py-1.5 bg-[#111f18]/80 backdrop-blur rounded-full border border-emerald-500/20 shadow-sm">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping mr-1" />
                {waveformBars.map((height, i) => (
                  <div
                    key={i}
                    className="w-1 bg-emerald-400 rounded-full transition-all duration-75"
                    style={{ height: `${height}px` }}
                  />
                ))}
              </div>
              <div className="mt-2 text-center max-w-md px-3 py-1 bg-[#111f18]/90 rounded-xl border border-emerald-500/20 shadow-sm text-sm font-medium text-emerald-300">
                {transcript ? (
                  <span>&ldquo;{transcript}&rdquo;</span>
                ) : (
                  <span className="text-gray-500 italic">
                    {isUrdu ? 'بولیں، الفاظ یہاں نظر آئیں گے...' : 'Boliye, alfaaz yahan aayenge...'}
                  </span>
                )}
              </div>
            </div>
          )}

          {permissionError && (
            <div className="mt-3 flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl max-w-lg text-center animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{permissionError}</span>
            </div>
          )}
        </div>
      )}

      {/* Existing Typed Command Bar (100% preserved) */}
      <form onSubmit={handleSubmit} className="max-w-2xl mx-auto mb-4 mt-4 relative">
        <input
          type="text"
          value={inputText}
          onChange={e => setInputText(e.target.value)}
          placeholder={isUrdu ? 'یا یہاں لکھیں...' : 'Ya yahan likhein...'}
          className="w-full bg-[#111f18] rounded-full py-3.5 pl-6 pr-14 text-sm font-medium text-white placeholder:text-gray-600 border border-[#1a3a2a] shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500/30 transition"
        />
        <button
          type="submit"
          className="absolute right-1.5 top-1.5 bottom-1.5 w-11 h-11 bg-emerald-500 hover:bg-emerald-600 text-white rounded-full flex items-center justify-center shadow-sm transition active:scale-95"
          aria-label="Send message"
        >
          <Send className="w-4 h-4 text-white -rotate-12 translate-x-0.5" />
        </button>
      </form>

      {/* Existing Quick Action Chips (100% preserved) */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {([
          { type: 'sale' as const, icon: ShoppingCart, en: 'Nayi Sale', ur: 'نئی سیل' },
          { type: 'udhaar' as const, icon: Handshake, en: 'Udhaar', ur: 'ادھار' },
          { type: 'stock' as const, icon: Package, en: 'Stock Check', ur: 'سٹاک چیک' },
          { type: 'khata' as const, icon: BookOpen, en: 'Hisab Dekhein', ur: 'حساب دیکھیں' }
        ] as const).map(chip => (
          <button
            key={chip.type}
            type="button"
            onClick={() => onQuickAction(chip.type)}
            className="flex items-center gap-2 px-4 py-2 bg-[#111f18]/80 hover:bg-[#162b1f] rounded-full border border-[#1a3a2a] text-xs font-semibold text-gray-400 hover:text-emerald-300 shadow-sm hover:border-emerald-500/20 transition active:scale-95"
          >
            <chip.icon className="w-4 h-4" />
            <span>{isUrdu ? chip.ur : chip.en}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
