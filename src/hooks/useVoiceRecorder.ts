import { useState, useRef, useEffect, useCallback } from 'react';

// Declare types for Web Speech API
interface IWindow extends Window {
  webkitSpeechRecognition?: any;
  SpeechRecognition?: any;
}

export interface UseVoiceRecorderProps {
  onTranscriptChange?: (text: string, isFinal: boolean) => void;
  onRecordingComplete?: (finalText: string) => void;
  language?: 'ur-PK' | 'en-PK' | 'en-US';
}

export function useVoiceRecorder({
  onTranscriptChange,
  onRecordingComplete,
  language = 'ur-PK'
}: UseVoiceRecorderProps = {}) {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0); // 0 to 100 for live waveform
  const [waveformBars, setWaveformBars] = useState<number[]>([10, 15, 8, 12, 20, 14, 18, 9]);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const finalTranscriptAccumulator = useRef('');

  // Setup SpeechRecognition if supported in browser
  const setupSpeechRecognition = useCallback(() => {
    const win = window as unknown as IWindow;
    const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      return null;
    }

    const recognition = new SpeechRecognitionClass();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language;

    recognition.onresult = (event: any) => {
      let interim = '';
      let currentFinal = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const item = event.results[i];
        if (item.isFinal) {
          currentFinal += item[0].transcript + ' ';
        } else {
          interim += item[0].transcript;
        }
      }

      if (currentFinal) {
        finalTranscriptAccumulator.current += currentFinal;
      }

      const activeText = (finalTranscriptAccumulator.current + interim).trim();
      setTranscript(activeText);
      if (onTranscriptChange) {
        onTranscriptChange(activeText, false);
      }
    };

    recognition.onerror = (event: any) => {
      console.warn('SpeechRecognition notice:', event.error);
      if (event.error === 'not-allowed') {
        setPermissionError('Microphone permission deny ho gaya hai. Barah-e-karam permission allow karein.');
      }
    };

    return recognition;
  }, [language, onTranscriptChange]);

  // Audio Analyser Loop for Real Microphone Waveform
  const updateAudioMeter = useCallback(() => {
    if (!analyserRef.current) return;

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(dataArray);

    // Calculate RMS / volume level
    let sum = 0;
    const binCount = 8;
    const bars: number[] = [];
    const step = Math.floor(dataArray.length / binCount);

    for (let i = 0; i < binCount; i++) {
      let barSum = 0;
      for (let j = 0; j < step; j++) {
        barSum += dataArray[i * step + j];
      }
      const barAvg = barSum / step;
      bars.push(Math.max(8, Math.min(48, Math.round((barAvg / 255) * 48))));
      sum += barAvg;
    }

    const overallLevel = Math.round((sum / (binCount * 255)) * 100);
    setAudioLevel(overallLevel);
    setWaveformBars(bars);

    animFrameRef.current = requestAnimationFrame(updateAudioMeter);
  }, []);

  const startRecording = async () => {
    setPermissionError(null);
    setTranscript('');
    finalTranscriptAccumulator.current = '';

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      mediaStreamRef.current = stream;

      // AudioContext setup
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;

      const sourceNode = audioCtx.createMediaStreamSource(stream);
      const analyserNode = audioCtx.createAnalyser();
      analyserNode.fftSize = 64;
      sourceNode.connect(analyserNode);
      analyserRef.current = analyserNode;

      // Start Speech Recognition
      const recognition = setupSpeechRecognition();
      if (recognition) {
        recognitionRef.current = recognition;
        try {
          recognition.start();
        } catch (e) {
          console.warn('SpeechRecognition start error:', e);
        }
      }

      setIsRecording(true);
      animFrameRef.current = requestAnimationFrame(updateAudioMeter);
    } catch (err: any) {
      console.error('Microphone access failed:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setPermissionError('Microphone permission nahi mili. Aap browser settings se mic allow karein ya neechay type karein.');
      } else {
        setPermissionError('Microphone connect nahi ho saka: ' + (err.message || 'Unknown error'));
      }
      setIsRecording(false);
    }
  };

  const stopRecording = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    setIsRecording(false);
    setAudioLevel(0);
    setWaveformBars([10, 15, 8, 12, 20, 14, 18, 9]);

    const finalText = (finalTranscriptAccumulator.current || transcript).trim();
    if (onRecordingComplete) {
      onRecordingComplete(finalText);
    }
  }, [transcript, onRecordingComplete]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (mediaStreamRef.current) mediaStreamRef.current.getTracks().forEach(t => t.stop());
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) {}
      }
    };
  }, []);

  return {
    isRecording,
    transcript,
    audioLevel,
    waveformBars,
    permissionError,
    startRecording,
    stopRecording,
    setTranscript,
    clearError: () => setPermissionError(null)
  };
}
