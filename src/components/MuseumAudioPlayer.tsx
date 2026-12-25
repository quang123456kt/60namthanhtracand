import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MuseumGalleryRoom, NarrationStatus } from '../types';
import {
  buildRoomNarrationText,
  formatSpeedLabel,
  isSpeechSynthesisSupported,
  NARRATION_SPEED_OPTIONS,
  NarrationSpeed,
  selectVietnameseVoice,
} from '../utils/speechNarration';

interface MuseumAudioPlayerProps {
  room: MuseumGalleryRoom;
}

export const MuseumAudioPlayer: React.FC<MuseumAudioPlayerProps> = ({ room }) => {
  const supported = isSpeechSynthesisSupported();
  const [status, setStatus] = useState<NarrationStatus>(supported ? 'idle' : 'unsupported');
  const [speed, setSpeed] = useState<NarrationSpeed>(1);
  const [showTranscript, setShowTranscript] = useState(false);
  const [activeVoiceName, setActiveVoiceName] = useState<string | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!supported) {
      setStatus('unsupported');
      return;
    }

    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      const matched = selectVietnameseVoice(voices);
      setActiveVoiceName(matched ? `${matched.name} (${matched.lang})` : null);
    };

    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [supported]);

  // Dừng đọc sạch sẽ khi đổi phòng hoặc rời trang
  useEffect(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setStatus('idle');
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [room.id, supported]);

  const startPlayback = (rateToUse: NarrationSpeed) => {
    if (!supported) return;
    window.speechSynthesis.cancel();

    const text = buildRoomNarrationText(room.title, room.verifiedNarrationScript);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'vi-VN';
    utterance.rate = rateToUse;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice = selectVietnameseVoice(voices);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onstart = () => setStatus('playing');
    utterance.onpause = () => setStatus('paused');
    utterance.onresume = () => setStatus('playing');
    utterance.onend = () => {
      utteranceRef.current = null;
      setStatus('idle');
    };
    utterance.onerror = () => {
      utteranceRef.current = null;
      setStatus('idle');
    };

    utteranceRef.current = utterance;
    setStatus('playing');
    window.speechSynthesis.speak(utterance);
  };

  const handlePause = () => {
    if (!supported || status !== 'playing') return;
    try {
      window.speechSynthesis.pause();
    } catch {
      // ignore browser quirk
    }
    setStatus('paused');
  };

  const handleResume = () => {
    if (!supported || status !== 'paused') return;
    try {
      window.speechSynthesis.resume();
      setStatus('playing');
    } catch {
      startPlayback(speed);
    }
  };

  const handleStop = () => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setStatus('idle');
  };

  const handleSpeedChange = (nextSpeed: NarrationSpeed) => {
    setSpeed(nextSpeed);
    if (supported && (status === 'playing' || status === 'paused')) {
      startPlayback(nextSpeed);
    }
  };

  const statusText =
    status === 'playing'
      ? 'Đang phát'
      : status === 'paused'
      ? 'Đã tạm dừng'
      : null;

  return (
    <section
      aria-label="Trình thuyết minh giọng đọc tiếng Việt"
      className="rounded-2xl border border-[#D4AF37]/45 bg-[#FAF7EF] dark:bg-stone-900 p-4 sm:p-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Left info */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#800000] dark:text-amber-300">
            {supported ? (
              <Volume2 className="h-4 w-4 shrink-0" />
            ) : (
              <VolumeX className="h-4 w-4 shrink-0 text-stone-500" />
            )}
            <span>Thuyết minh bảo tàng bằng giọng đọc tiếng Việt (Web Speech API)</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#124734] dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Chỉ đọc tư liệu đã kiểm chứng
            </span>
            {statusText && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#B91C1C] dark:text-amber-300 font-mono">
                  {statusText}
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {room.narrationSourceSummary}
            {activeVoiceName ? ` · Giọng hệ thống: ${activeVoiceName}` : ''}
          </p>
        </div>

        {/* Right controls */}
        <div className="flex flex-wrap lg:flex-nowrap lg:shrink-0 items-center gap-2">
          {supported ? (
            <>
              {status === 'idle' && (
                <button
                  type="button"
                  onClick={() => startPlayback(speed)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#800000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660000] transition-colors whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Phát thuyết minh
                </button>
              )}

              {status === 'playing' && (
                <button
                  type="button"
                  onClick={handlePause}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#e5c24f] transition-colors whitespace-nowrap"
                >
                  <Pause className="h-3.5 w-3.5" />
                  Tạm dừng
                </button>
              )}

              {status === 'paused' && (
                <button
                  type="button"
                  onClick={handleResume}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#124734] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0e3829] transition-colors whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Tiếp tục
                </button>
              )}

              {(status === 'playing' || status === 'paused') && (
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="Dừng thuyết minh"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5" />
                  Dừng
                </button>
              )}

              {status === 'paused' && (
                <button
                  type="button"
                  onClick={() => startPlayback(speed)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Đọc lại
                </button>
              )}

              {/* Speed segmented control */}
              <div
                className="inline-flex items-center rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-0.5"
                role="group"
                aria-label="Thay đổi tốc độ đọc"
              >
                <span className="px-2 text-[11px] font-medium text-stone-500 dark:text-stone-400 whitespace-nowrap">
                  Tốc độ:
                </span>
                {NARRATION_SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSpeedChange(opt)}
                    aria-pressed={speed === opt}
                    className={`min-h-[34px] rounded-md px-2.5 text-xs font-mono font-semibold transition-colors whitespace-nowrap ${
                      speed === opt
                        ? 'bg-[#800000] text-white'
                        : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {formatSpeedLabel(opt)}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
              Trình duyệt/thiết bị hiện tại chưa hỗ trợ Web Speech API giọng đọc trực tiếp.
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            aria-expanded={showTranscript}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            {showTranscript ? 'Ẩn lời thuyết minh' : 'Xem lời thuyết minh'}
          </button>
        </div>
      </div>

      {showTranscript && (
        <div className="mt-4 border-t border-stone-200 dark:border-stone-800 pt-3 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5">
            Văn bản thuyết minh chuẩn hóa ({room.roomNumber} · {room.periodSpan})
          </p>
          <p>{room.verifiedNarrationScript}</p>
        </div>
      )}
    </section>
  );
};
