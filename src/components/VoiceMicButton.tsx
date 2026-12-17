import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechConstructor(): (new () => SpeechRecognitionInstanceLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface VoiceMicButtonProps {
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (msg: string) => void;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function VoiceMicButton({
  onTranscript,
  onError,
  label,
  compact = false,
  className = '',
}: VoiceMicButtonProps) {
  const { t, meta } = useLanguage();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    };
  }, []);

  const handleToggle = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setListening(false);
      return;
    }

    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) {
      onError?.(t.voiceNotSupported);
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = meta.speechLocale;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          combined += res[0]?.transcript ?? '';
          if (res.isFinal) hasFinal = true;
        }
        onTranscript(combined.trim(), hasFinal);
      };

      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          onError?.('Please allow microphone permission in your browser to speak.');
        } else if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
          onError?.('Could not hear clearly. Please try tapping the microphone again.');
        }
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      onError?.(t.voiceNotSupported);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={listening ? t.stopListening : label || t.speakQuestion}
      aria-label={listening ? t.stopListening : label || t.speakQuestion}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border transition-colors cursor-pointer shrink-0 ${
        listening
          ? 'border-rose-400 bg-rose-500/25 text-rose-100'
          : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
      } ${compact ? 'px-2.5 py-2 text-xs' : 'px-3.5 py-2.5 text-sm font-medium'} ${className}`}
    >
      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      {!compact && <span>{listening ? t.stopListening : label || t.speakQuestion}</span>}
    </button>
  );
}

export function ReadAloudButton({ text }: { text: string }) {
  const { t, meta } = useLanguage();
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }

  const toggleSpeak = () => {
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = meta.speechLocale;
    utterance.rate = 0.92;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <button
      type="button"
      onClick={toggleSpeak}
      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-black/40 px-2.5 py-1 text-xs text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
    >
      {speaking ? <VolumeX className="w-3.5 h-3.5 text-amber-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
      <span>{speaking ? t.stopReading : t.listenAloud}</span>
    </button>
  );
}
