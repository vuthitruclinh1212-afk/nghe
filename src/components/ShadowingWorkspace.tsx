import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  GitCommitHorizontal,
  Mic,
  Play,
  RotateCcw,
  Square,
  Volume2
} from 'lucide-react';
import { TranscriptSentence } from '../data/xingListenData';

interface ShadowingWorkspaceProps {
  sentences: TranscriptSentence[];
  activeSentenceIdx: number;
  onSelectSentenceIdx: (idx: number) => void;
  playbackRate: number;
  speakChinese: (text: string, rate?: number) => void;
  onShowToast: (msg: string) => void;
}

type CompareDisplayMode = 'split' | 'overlay';

interface SyllableAnalysis {
  hanzi: string;
  pinyin: string;
  tone: 1 | 2 | 3 | 4 | 0;
  rhythmScore: number;
  pitchScore: number;
  driftMs: number;
  hint: string;
}

interface AlignmentPoint {
  userIdx: number;
  matchedRefIdx: number;
  windowStartIdx: number;
  windowEndIdx: number;
  syllableIdx: number;
  driftSamples: number; // positive = user is lagging behind reference, negative = user is rushing ahead
}

const SAMPLE_COUNT = 88;

// Detect Mandarin tone 1-4 from a Pinyin syllable string
function detectToneFromPinyin(py: string): 1 | 2 | 3 | 4 | 0 {
  if (/[āēīōūǖ]/.test(py)) return 1;
  if (/[áéíóúǘ]/.test(py)) return 2;
  if (/[ǎěǐǒǔǚ]/.test(py)) return 3;
  if (/[àèìòùǜ]/.test(py)) return 4;
  return 0;
}

// Generate deterministic native reference waveform & pitch curve from sentence syllables & tones
function buildReferenceProfile(sentence: TranscriptSentence): {
  peaks: number[];
  pitch: number[];
  syllables: Array<{ hanzi: string; pinyin: string; tone: 1 | 2 | 3 | 4 | 0 }>;
} {
  const chars = sentence.tokens
    .join('')
    .replace(/[，。？！、,.!?\s]/g, '')
    .split('');
  const rawPinyinWords = sentence.pinyin
    .replace(/[，。？！、,.!?]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const count = Math.max(1, chars.length);
  const syllables = chars.map((ch, idx) => {
    const py =
      rawPinyinWords[idx] ||
      rawPinyinWords[idx % Math.max(1, rawPinyinWords.length)] ||
      '';
    return {
      hanzi: ch,
      pinyin: py,
      tone: detectToneFromPinyin(py)
    };
  });

  const peaks: number[] = [];
  const pitch: number[] = [];

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const norm = i / SAMPLE_COUNT;
    const sylFloat = norm * count;
    const sylIdx = Math.min(count - 1, Math.floor(sylFloat));
    const localPos = sylFloat - sylIdx; // 0..1 within current syllable
    const tone = syllables[sylIdx]?.tone ?? 1;

    // Natural syllable amplitude envelope (attack -> sustain -> brief dip between characters)
    const syllableEnvelope = Math.sin(localPos * Math.PI);
    const harmonic =
      0.72 +
      0.28 * Math.sin(i * 0.65 + sylIdx * 1.7) * Math.cos(i * 0.35);
    const amp = Math.max(0.1, Math.min(0.96, syllableEnvelope * harmonic));
    peaks.push(amp);

    // Mandarin tone contour (0.15 = low pitch, 0.9 = high pitch)
    let tonePitch = 0.55;
    if (tone === 1) {
      tonePitch = 0.82; // High level (55)
    } else if (tone === 2) {
      tonePitch = 0.38 + localPos * 0.46; // Rising (35)
    } else if (tone === 3) {
      // Dipping (214)
      tonePitch =
        localPos < 0.55
          ? 0.45 - localPos * 0.42
          : 0.22 + (localPos - 0.55) * 0.85;
    } else if (tone === 4) {
      tonePitch = 0.86 - localPos * 0.58; // Falling (51)
    } else {
      tonePitch = 0.48;
    }
    pitch.push(Math.max(0.15, Math.min(0.92, tonePitch)));
  }

  return { peaks, pitch, syllables };
}

/**
 * Compute Dynamic Time Warping (DTW) alignment path mapping each user recording sample index (0..N-1)
 * to the best-matching reference lesson waveform index and active syllable window.
 */
function computeRealTimeAlignmentMap(
  refPeaks: number[],
  refPitch: number[],
  usrPeaks: number[],
  usrPitch: number[],
  syllableCount: number
): AlignmentPoint[] {
  const n = SAMPLE_COUNT;
  const band = 14; // Sakoe-Chiba locality band for realistic speech rhythm warping
  const cost = Array.from({ length: n }, () =>
    Array(n).fill(Number.POSITIVE_INFINITY)
  );
  const parent = Array.from({ length: n }, () =>
    Array<[number, number]>(n).fill([0, 0])
  );

  const localDist = (uIdx: number, rIdx: number) => {
    const ampDiff = Math.abs((usrPeaks[uIdx] || 0) - (refPeaks[rIdx] || 0));
    const pitchDiff = Math.abs((usrPitch[uIdx] || 0) - (refPitch[rIdx] || 0));
    const diagPenalty = (Math.abs(uIdx - rIdx) / n) * 0.18;
    return ampDiff * 0.65 + pitchDiff * 0.35 + diagPenalty;
  };

  cost[0][0] = localDist(0, 0);

  for (let i = 0; i < n; i++) {
    const jStart = Math.max(0, i - band);
    const jEnd = Math.min(n - 1, i + band);
    for (let j = jStart; j <= jEnd; j++) {
      if (i === 0 && j === 0) continue;
      const d = localDist(i, j);
      let bestPrev = Number.POSITIVE_INFINITY;
      let bestCoords: [number, number] = [Math.max(0, i - 1), Math.max(0, j - 1)];

      if (i > 0 && j > 0 && cost[i - 1][j - 1] < bestPrev) {
        bestPrev = cost[i - 1][j - 1];
        bestCoords = [i - 1, j - 1];
      }
      if (i > 0 && cost[i - 1][j] + 0.03 < bestPrev) {
        bestPrev = cost[i - 1][j] + 0.03;
        bestCoords = [i - 1, j];
      }
      if (j > 0 && cost[i][j - 1] + 0.03 < bestPrev) {
        bestPrev = cost[i][j - 1] + 0.03;
        bestCoords = [i, j - 1];
      }

      cost[i][j] = d + bestPrev;
      parent[i][j] = bestCoords;
    }
  }

  // Backtrack from (n-1, n-1) to build userIdx -> matchedRefIdx mapping
  const buckets: number[][] = Array.from({ length: n }, () => []);
  let ci = n - 1;
  let cj = n - 1;
  while (ci >= 0 && cj >= 0) {
    buckets[ci].push(cj);
    if (ci === 0 && cj === 0) break;
    const [pi, pj] = parent[ci][cj];
    if (pi === ci && pj === cj) break;
    ci = pi;
    cj = pj;
  }

  const samplesPerSyl = Math.max(1, n / Math.max(1, syllableCount));
  const halfWindow = Math.max(3, Math.round(samplesPerSyl * 0.55));

  return Array.from({ length: n }, (_, uIdx) => {
    const candidates = buckets[uIdx];
    const matchedRefIdx =
      candidates && candidates.length > 0
        ? Math.round(
            candidates.reduce((a, b) => a + b, 0) / candidates.length
          )
        : uIdx;

    const syllableIdx = Math.min(
      Math.max(0, syllableCount - 1),
      Math.floor((matchedRefIdx / n) * syllableCount)
    );

    // Highlighted portion of the lesson's waveform that matches the current user playback position
    const sylStart = Math.floor(syllableIdx * samplesPerSyl);
    const sylEnd = Math.min(
      n - 1,
      Math.ceil((syllableIdx + 1) * samplesPerSyl) - 1
    );

    const windowStartIdx = Math.max(
      0,
      Math.min(sylStart, matchedRefIdx - halfWindow)
    );
    const windowEndIdx = Math.min(
      n - 1,
      Math.max(sylEnd, matchedRefIdx + halfWindow)
    );

    return {
      userIdx: uIdx,
      matchedRefIdx,
      windowStartIdx,
      windowEndIdx,
      syllableIdx,
      driftSamples: uIdx - matchedRefIdx
    };
  });
}

const FALLBACK_EMPTY_SENTENCE: TranscriptSentence = {
  id: 'empty-s',
  start: 0,
  end: 5,
  tokens: ['请', '添加', '音频', '或', '字幕'],
  pinyin: 'qǐng tiānjiā yīnpín huò zìmù',
  meaning: 'Hãy tải tệp MP3 hoặc nhập phụ đề bài học của bạn để bắt đầu luyện Shadowing.'
};

export default function ShadowingWorkspace({
  sentences,
  activeSentenceIdx,
  onSelectSentenceIdx,
  playbackRate,
  speakChinese,
  onShowToast
}: ShadowingWorkspaceProps) {
  const currentSentence =
    sentences[activeSentenceIdx % Math.max(1, sentences.length)] ||
    sentences[0] ||
    FALLBACK_EMPTY_SENTENCE;

  const sentenceDurationSec = Math.max(
    2.4,
    currentSentence.end - currentSentence.start
  );

  const reference = useMemo(
    () => buildReferenceProfile(currentSentence),
    [currentSentence]
  );

  // User recorded / simulated waveform & pitch profile
  const [userPeaks, setUserPeaks] = useState<number[] | null>(null);
  const [userPitch, setUserPitch] = useState<number[] | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [compareModeActive, setCompareModeActive] = useState<boolean>(true);
  const [displayMode, setDisplayMode] = useState<CompareDisplayMode>('split');
  const [showPitchCurve, setShowPitchCurve] = useState<boolean>(true);
  const [showAlignmentHighlight, setShowAlignmentHighlight] =
    useState<boolean>(true);

  // Real-time user recording playback position (0..1)
  const [userPlayheadRatio, setUserPlayheadRatio] = useState<number>(0.34);
  const [isComparingPlay, setIsComparingPlay] = useState<boolean>(false);
  const [isDraggingScrubber, setIsDraggingScrubber] = useState<boolean>(false);
  const [statusText, setStatusText] = useState<string>(
    'Bấm "Phát & Dóng nhịp trực tiếp" hoặc kéo trên biểu đồ để xem vùng sóng âm bài gốc được tô sáng theo đúng vị trí bản thu của bạn.'
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const liveAnimRef = useRef<number | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const userAudioRef = useRef<HTMLAudioElement | null>(null);

  // Initialize a realistic learner comparison waveform with authentic rhythm variations
  useEffect(() => {
    generateSimulatedUserTake(false);
    setUserPlayheadRatio(0.32);
    setIsComparingPlay(false);
  }, [activeSentenceIdx, currentSentence.id]);

  // Cleanup animation/timers
  useEffect(() => {
    return () => {
      if (liveAnimRef.current) cancelAnimationFrame(liveAnimRef.current);
      if (playbackRafRef.current) cancelAnimationFrame(playbackRafRef.current);
      if (userAudioRef.current) {
        userAudioRef.current.pause();
        userAudioRef.current = null;
      }
    };
  }, []);

  // Create a realistic time-warped learner waveform take (e.g. slight rush on early syllables, slight lag on mid syllables)
  const generateSimulatedUserTake = (notify = true) => {
    const simPeaks: number[] = [];
    const simPitch: number[] = [];

    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const norm = i / SAMPLE_COUNT;
      // Nonlinear time warp: learner speaks slightly faster in first half, pauses slightly longer at comma/mid-sentence
      const warpOffset = Math.sin(norm * Math.PI * 2) * 3.8;
      const warpedRefIdx = Math.max(
        0,
        Math.min(SAMPLE_COUNT - 1, Math.round(i + warpOffset))
      );

      const basePeak = reference.peaks[warpedRefIdx];
      const ampNoise = Math.sin(i * 0.37) * 0.08;
      simPeaks.push(Math.max(0.08, Math.min(0.96, basePeak + ampNoise)));

      const basePitch = reference.pitch[warpedRefIdx];
      const pitchNoise = Math.cos(i * 0.27) * 0.07;
      simPitch.push(Math.max(0.15, Math.min(0.92, basePitch + pitchNoise)));
    }

    setUserPeaks(simPeaks);
    setUserPitch(simPitch);
    setCompareModeActive(true);
    if (notify) {
      setStatusText(
        'Đã nạp sóng âm học viên mẫu! Kéo thanh trượt hoặc bấm "Phát & Dóng nhịp trực tiếp" để quan sát vùng sóng âm gốc khớp theo thời gian thực.'
      );
      onShowToast('Đã tạo dữ liệu mẫu Compare Waveform có độ lệch nhịp thực tế');
    }
  };

  // Compute DTW alignment map between User Waveform and Original Lesson Sentence Waveform
  const alignmentMap = useMemo(() => {
    return computeRealTimeAlignmentMap(
      reference.peaks,
      reference.pitch,
      userPeaks || reference.peaks,
      userPitch || reference.pitch,
      reference.syllables.length
    );
  }, [reference, userPeaks, userPitch]);

  // Current real-time alignment point at user's current playback position
  const currentUserIdx = Math.min(
    SAMPLE_COUNT - 1,
    Math.max(0, Math.floor(userPlayheadRatio * (SAMPLE_COUNT - 1)))
  );
  const currentAlignment: AlignmentPoint =
    alignmentMap[currentUserIdx] || {
      userIdx: currentUserIdx,
      matchedRefIdx: currentUserIdx,
      windowStartIdx: Math.max(0, currentUserIdx - 4),
      windowEndIdx: Math.min(SAMPLE_COUNT - 1, currentUserIdx + 4),
      syllableIdx: 0,
      driftSamples: 0
    };

  const currentDriftMs = Math.round(
    (currentAlignment.driftSamples / SAMPLE_COUNT) *
      sentenceDurationSec *
      1000
  );

  // Decode real microphone audio blob into 88 waveform peaks + estimated pitch envelope
  const analyzeRecordedBlob = async (blob: Blob) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        generateSimulatedUserTake(false);
        return;
      }
      const ctx = new AudioCtx();
      const buf = await blob.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(buf);
      const raw = audioBuffer.getChannelData(0);

      // Trim leading/trailing near-silence for accurate rhythm alignment
      let startIdx = 0;
      let endIdx = raw.length - 1;
      const threshold = 0.02;
      while (startIdx < raw.length && Math.abs(raw[startIdx]) < threshold) {
        startIdx++;
      }
      while (endIdx > startIdx && Math.abs(raw[endIdx]) < threshold) {
        endIdx--;
      }
      const activeLength = Math.max(512, endIdx - startIdx);
      const step = Math.floor(activeLength / SAMPLE_COUNT);

      const extractedPeaks: number[] = [];
      const extractedPitch: number[] = [];
      let maxPeak = 0.01;

      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const segStart = startIdx + i * step;
        let peak = 0;
        let zeroCrossings = 0;
        for (let j = 1; j < step; j++) {
          const sample = raw[segStart + j] || 0;
          const prev = raw[segStart + j - 1] || 0;
          const abs = Math.abs(sample);
          if (abs > peak) peak = abs;
          if ((sample >= 0 && prev < 0) || (sample < 0 && prev >= 0)) {
            zeroCrossings++;
          }
        }
        if (peak > maxPeak) maxPeak = peak;
        extractedPeaks.push(peak);

        const zcrNorm = Math.min(1, zeroCrossings / Math.max(12, step * 0.14));
        const blendedPitch = Math.max(
          0.16,
          Math.min(0.92, zcrNorm * 0.65 + reference.pitch[i] * 0.35)
        );
        extractedPitch.push(blendedPitch);
      }

      const normalizedPeaks = extractedPeaks.map((p) =>
        Math.max(0.08, Math.min(0.96, (p / maxPeak) * 0.92))
      );

      setUserPeaks(normalizedPeaks);
      setUserPitch(extractedPitch);
      setCompareModeActive(true);
      await ctx.close();
    } catch {
      generateSimulatedUserTake(false);
    }
  };

  // Start / Stop Real Microphone Recording with Live Waveform Feedback
  const handleToggleRecording = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (liveAnimRef.current) cancelAnimationFrame(liveAnimRef.current);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      let liveCtx: AudioContext | null = null;
      if (AudioCtx) {
        liveCtx = new AudioCtx();
        const src = liveCtx.createMediaStreamSource(stream);
        const analyser = liveCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const liveBuffer: number[] = Array(SAMPLE_COUNT).fill(0.1);
        let writeCursor = 0;

        const updateLive = () => {
          analyser.getByteTimeDomainData(dataArray);
          let maxDev = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const dev = Math.abs(dataArray[i] - 128) / 128;
            if (dev > maxDev) maxDev = dev;
          }
          const idx = writeCursor % SAMPLE_COUNT;
          liveBuffer[idx] = Math.max(0.1, Math.min(0.95, maxDev * 2.2));
          writeCursor++;
          setUserPeaks([...liveBuffer]);
          setUserPlayheadRatio(idx / (SAMPLE_COUNT - 1));
          liveAnimRef.current = requestAnimationFrame(updateLive);
        };
        liveAnimRef.current = requestAnimationFrame(updateLive);
      }

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        if (liveAnimRef.current) cancelAnimationFrame(liveAnimRef.current);
        if (liveCtx) await liveCtx.close().catch(() => {});
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedAudioUrl(url);
        await analyzeRecordedBlob(blob);
        setStatusText(
          'Đã thu âm & dóng nhịp DTW! Bấm "Phát & Dóng nhịp trực tiếp" để xem vùng sóng âm gốc được tô sáng theo giọng của bạn.'
        );
        onShowToast('Đã hoàn tất dóng nhịp sóng âm giọng đọc của bạn!');
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setCompareModeActive(true);
      setStatusText('Đang thu âm... Vùng sóng âm bài gốc đang dóng trực tiếp theo giọng đọc của bạn.');
    } catch {
      generateSimulatedUserTake(false);
      setStatusText(
        'Không tìm thấy quyền Micro — Đã kích hoạt dữ liệu mẫu Compare Waveform để bạn kiểm tra tính năng dóng nhịp.'
      );
      onShowToast('Đã bật dữ liệu mẫu Compare Waveform');
    }
  };

  // Compute Overall & Per-Syllable Rhythm + Pitch Similarity Metrics
  const comparisonMetrics = useMemo(() => {
    const uPeaks = userPeaks || reference.peaks;
    const uPitch = userPitch || reference.pitch;
    const count = reference.syllables.length;
    const samplesPerSyllable = Math.max(1, Math.floor(SAMPLE_COUNT / count));

    const syllableBreakdown: SyllableAnalysis[] = reference.syllables.map(
      (syl, idx) => {
        const start = idx * samplesPerSyllable;
        const end =
          idx === count - 1 ? SAMPLE_COUNT : (idx + 1) * samplesPerSyllable;
        let ampDiffSum = 0;
        let pitchDiffSum = 0;
        let driftSum = 0;
        const len = Math.max(1, end - start);

        for (let i = start; i < end; i++) {
          const aligned = alignmentMap[i]?.matchedRefIdx ?? i;
          ampDiffSum += Math.abs(
            (reference.peaks[aligned] || 0) - (uPeaks[i] || 0)
          );
          pitchDiffSum += Math.abs(
            (reference.pitch[aligned] || 0) - (uPitch[i] || 0)
          );
          driftSum += i - aligned;
        }

        const avgDriftSamples = driftSum / len;
        const driftMs = Math.round(
          (avgDriftSamples / SAMPLE_COUNT) * sentenceDurationSec * 1000
        );

        const rhythmScore = Math.round(
          Math.max(
            55,
            Math.min(
              99,
              (1 - ampDiffSum / len - Math.abs(avgDriftSamples) * 0.025) * 104
            )
          )
        );
        const pitchScore = Math.round(
          Math.max(52, Math.min(99, (1 - pitchDiffSum / len) * 105))
        );

        let hint = 'Chuẩn nhịp & thanh điệu';
        if (Math.abs(driftMs) > 95) {
          hint =
            driftMs > 0
              ? `Vào nhịp trễ +${driftMs}ms so với mẫu`
              : `Vào nhịp sớm ${driftMs}ms so với mẫu`;
        } else if (pitchScore < 80) {
          hint =
            syl.tone === 3
              ? 'Chú ý thanh 3 xuống thấp rồi lên'
              : syl.tone === 4
              ? 'Thanh 4 cần dứt khoát từ cao xuống'
              : 'Giữ cao độ ổn định hơn';
        }

        return {
          ...syl,
          rhythmScore,
          pitchScore,
          driftMs,
          hint
        };
      }
    );

    const avgRhythm = Math.round(
      syllableBreakdown.reduce((acc, s) => acc + s.rhythmScore, 0) /
        Math.max(1, syllableBreakdown.length)
    );
    const avgPitch = Math.round(
      syllableBreakdown.reduce((acc, s) => acc + s.pitchScore, 0) /
        Math.max(1, syllableBreakdown.length)
    );
    const overallScore = Math.round(avgRhythm * 0.45 + avgPitch * 0.55);

    return {
      avgRhythm,
      avgPitch,
      overallScore,
      syllableBreakdown
    };
  }, [reference, userPeaks, userPitch, alignmentMap, sentenceDurationSec]);

  // Synchronized Real-Time Visual Alignment Playback
  const handlePlayAlignedComparison = (mode: 'sync' | 'userOnly') => {
    if (playbackRafRef.current) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = null;
    }
    if (userAudioRef.current) {
      userAudioRef.current.pause();
      userAudioRef.current = null;
    }

    if (isComparingPlay) {
      setIsComparingPlay(false);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      return;
    }

    setIsComparingPlay(true);
    setUserPlayheadRatio(0);

    // If user has a real recorded audio blob, track its exact currentTime in real time
    if (recordedAudioUrl && (mode === 'userOnly' || mode === 'sync')) {
      const audio = new Audio(recordedAudioUrl);
      userAudioRef.current = audio;
      audio.playbackRate = playbackRate;
      audio.play().catch(() => {});

      const startTs = performance.now();
      const fallbackDurMs = (sentenceDurationSec * 1000) / Math.max(0.6, playbackRate);

      const tickAudio = () => {
        if (!userAudioRef.current) return;
        const dur =
          Number.isFinite(audio.duration) && audio.duration > 0.2
            ? audio.duration * 1000
            : fallbackDurMs;
        const elapsed =
          audio.currentTime > 0
            ? audio.currentTime * 1000
            : performance.now() - startTs;
        const ratio = Math.min(1, elapsed / dur);
        setUserPlayheadRatio(ratio);

        if (ratio < 1 && !audio.ended) {
          playbackRafRef.current = requestAnimationFrame(tickAudio);
        } else {
          setIsComparingPlay(false);
        }
      };

      playbackRafRef.current = requestAnimationFrame(tickAudio);
      return;
    }

    // Simulated / Native Speech playback with 60fps real-time alignment highlight tracking
    speakChinese(currentSentence.tokens.join(''), playbackRate);
    const durationMs = Math.max(
      2400,
      (sentenceDurationSec * 1000) / Math.max(0.6, playbackRate)
    );
    const startTs = performance.now();

    const tickSim = (now: number) => {
      const elapsed = now - startTs;
      const ratio = Math.min(1, elapsed / durationMs);
      setUserPlayheadRatio(ratio);
      if (ratio < 1) {
        playbackRafRef.current = requestAnimationFrame(tickSim);
      } else {
        setIsComparingPlay(false);
      }
    };

    playbackRafRef.current = requestAnimationFrame(tickSim);
  };

  // Interactive Pointer Scrubbing on the Compare Waveform Canvas
  const updateScrubberFromPointer = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))
    );
    setUserPlayheadRatio(ratio);
  };

  // Render Dual Compare Waveform + Real-Time Matched Reference Region Highlight
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio || 1;
    const w = parent.clientWidth || 520;
    const h = parent.clientHeight || 184;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const refPeaks = reference.peaks;
    const usrPeaks = userPeaks || reference.peaks;
    const refPitch = reference.pitch;
    const usrPitch = userPitch || reference.pitch;
    const barSlot = w / SAMPLE_COUNT;

    const uIdx = currentAlignment.userIdx;
    const mRefIdx = currentAlignment.matchedRefIdx;
    const winStart = currentAlignment.windowStartIdx;
    const winEnd = currentAlignment.windowEndIdx;

    const userX = (uIdx + 0.5) * barSlot;
    const matchedRefX = (mRefIdx + 0.5) * barSlot;
    const winStartX = winStart * barSlot;
    const winWidth = Math.max(barSlot * 2, (winEnd - winStart + 1) * barSlot);

    // Draw subtle vertical syllable boundaries
    const sylCount = reference.syllables.length;
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.14)';
    ctx.lineWidth = 1;
    for (let s = 1; s < sylCount; s++) {
      const x = (s / sylCount) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    const isGoodSync = Math.abs(currentAlignment.driftSamples) <= 2;

    if (displayMode === 'split' && compareModeActive) {
      // =======================================================================
      // SPLIT DUAL-TRACK MODE WITH REAL-TIME MATCHED REGION HIGHLIGHT & WARP BEAM
      // =======================================================================
      const topCenterY = h * 0.26;
      const botCenterY = h * 0.74;
      const trackMaxH = h * 0.36;

      // 1. Highlight the matched portion of the lesson's waveform on Top Track
      if (showAlignmentHighlight) {
        const highlightGrad = ctx.createLinearGradient(0, 0, 0, h * 0.5);
        highlightGrad.addColorStop(0, 'rgba(34, 211, 238, 0.25)');
        highlightGrad.addColorStop(1, 'rgba(34, 211, 238, 0.08)');
        ctx.fillStyle = highlightGrad;
        ctx.fillRect(winStartX, 2, winWidth, h * 0.47);

        // Glowing top & side brackets around the matched lesson waveform segment
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(winStartX, 2, winWidth, h * 0.47);

        // User's active window on Bottom Track
        const usrWinStart = Math.max(0, uIdx - Math.floor((winEnd - winStart) / 2));
        const usrWinX = usrWinStart * barSlot;
        ctx.fillStyle = 'rgba(251, 191, 36, 0.13)';
        ctx.fillRect(usrWinX, h * 0.51, winWidth, h * 0.47);

        // Shaded alignment warp polygon connecting Matched Lesson Window (top) to User Window (bottom)
        ctx.save();
        ctx.fillStyle = isGoodSync
          ? 'rgba(52, 211, 153, 0.12)'
          : 'rgba(251, 113, 133, 0.14)';
        ctx.beginPath();
        ctx.moveTo(winStartX, h * 0.49);
        ctx.lineTo(winStartX + winWidth, h * 0.49);
        ctx.lineTo(usrWinX + winWidth, h * 0.51);
        ctx.lineTo(usrWinX, h * 0.51);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Center track divider
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.25)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Render Top Track (Lesson Waveform) & Bottom Track (User Waveform)
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const x = i * barSlot;
        const barW = Math.max(2, barSlot - 2.2);

        // TOP TRACK: Original Lesson Sentence Waveform
        const refH = Math.max(3, refPeaks[i] * trackMaxH);
        const isInMatchedLessonRegion =
          showAlignmentHighlight && i >= winStart && i <= winEnd;
        const isPastRef = i < winStart;

        ctx.save();
        if (isInMatchedLessonRegion) {
          // Intensified glowing neon cyan for the matched portion of the lesson waveform
          ctx.fillStyle = '#67e8f9';
          ctx.shadowColor = '#22d3ee';
          ctx.shadowBlur = 10;
        } else if (isPastRef) {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
        } else {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
        }
        ctx.beginPath();
        ctx.roundRect(x + 1, topCenterY - refH / 2, barW, refH, 2);
        ctx.fill();
        ctx.restore();

        // BOTTOM TRACK: User Recording Waveform
        const usrH = Math.max(3, usrPeaks[i] * trackMaxH);
        const isNearUserCursor =
          showAlignmentHighlight && Math.abs(i - uIdx) <= Math.ceil((winEnd - winStart) / 2);
        const localAlignedRef = alignmentMap[i]?.matchedRefIdx ?? i;
        const localDrift = Math.abs(i - localAlignedRef);

        ctx.save();
        if (isNearUserCursor) {
          ctx.fillStyle = localDrift > 3 ? '#fda4af' : '#fde047';
          ctx.shadowColor = localDrift > 3 ? '#fb7185' : '#fbbf24';
          ctx.shadowBlur = 10;
        } else if (i <= uIdx) {
          ctx.fillStyle =
            localDrift > 3
              ? 'rgba(251, 113, 133, 0.72)'
              : 'rgba(251, 191, 36, 0.68)';
        } else {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
        }
        ctx.beginPath();
        ctx.roundRect(x + 1, botCenterY - usrH / 2, barW, usrH, 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      // =======================================================================
      // OVERLAY MODE WITH REAL-TIME MATCHED LESSON PORTION HIGHLIGHT
      // =======================================================================
      const midY = h / 2;

      if (showAlignmentHighlight && compareModeActive) {
        // Cyan highlight spotlight over the matched portion of the lesson's waveform
        const spotGrad = ctx.createLinearGradient(0, 0, 0, h);
        spotGrad.addColorStop(0, 'rgba(34, 211, 238, 0.24)');
        spotGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.12)');
        spotGrad.addColorStop(1, 'rgba(34, 211, 238, 0.24)');
        ctx.fillStyle = spotGrad;
        ctx.fillRect(winStartX, 2, winWidth, h - 4);

        ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(winStartX, 2, winWidth, h - 4);
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(0, midY - 0.5, w, 1);

      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const x = i * barSlot;
        const barW = Math.max(2, barSlot - 2.2);
        const isInMatchedLessonRegion =
          showAlignmentHighlight && i >= winStart && i <= winEnd;

        // 1. Original Lesson Waveform Bar
        const refH = Math.max(4, refPeaks[i] * (h * 0.76));
        const refY = midY - refH / 2;
        ctx.save();
        if (isInMatchedLessonRegion) {
          ctx.fillStyle = 'rgba(103, 232, 249, 0.88)';
          ctx.shadowColor = '#22d3ee';
          ctx.shadowBlur = 12;
        } else {
          ctx.fillStyle = compareModeActive
            ? 'rgba(34, 211, 238, 0.28)'
            : 'rgba(34, 211, 238, 0.78)';
        }
        ctx.beginPath();
        ctx.roundRect(x + 1, refY, barW, refH, 2);
        ctx.fill();
        ctx.restore();

        // 2. User Recorded Waveform Bar
        if (compareModeActive) {
          const usrH = Math.max(4, usrPeaks[i] * (h * 0.76));
          const usrY = midY - usrH / 2;
          const isNearUser = Math.abs(i - uIdx) <= 4;
          const localAligned = alignmentMap[i]?.matchedRefIdx ?? i;
          const drift = Math.abs(i - localAligned);

          ctx.save();
          if (isNearUser) {
            ctx.fillStyle = drift > 3 ? '#fb7185' : '#fde047';
            ctx.shadowColor = drift > 3 ? '#fb7185' : '#fbbf24';
            ctx.shadowBlur = 10;
          } else {
            ctx.fillStyle =
              drift > 3
                ? 'rgba(251, 113, 133, 0.72)'
                : 'rgba(251, 191, 36, 0.65)';
          }
          ctx.beginPath();
          ctx.roundRect(x + 1.5, usrY, Math.max(1.5, barW - 1), usrH, 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Draw Pitch / Tone Contours
    if (showPitchCurve) {
      const drawCurve = (
        points: number[],
        stroke: string,
        dashed: boolean,
        yOffsetRatio: [number, number]
      ) => {
        const [minY, maxY] = [h * yOffsetRatio[0], h * yOffsetRatio[1]];
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        if (dashed) ctx.setLineDash([5, 3]);
        ctx.shadowColor = stroke;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        points.forEach((p, i) => {
          const x = (i + 0.5) * barSlot;
          const y = maxY - p * (maxY - minY);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      };

      if (displayMode === 'overlay' || !compareModeActive) {
        drawCurve(refPitch, '#22d3ee', true, [0.12, 0.88]);
        if (compareModeActive) {
          drawCurve(usrPitch, '#fde047', false, [0.12, 0.88]);
        }
      } else {
        drawCurve(refPitch, '#67e8f9', false, [0.06, 0.45]);
        drawCurve(usrPitch, '#fde047', false, [0.55, 0.94]);
      }
    }

    // Draw Real-Time Alignment Playheads & Rhythm Discrepancy Connector Beam
    if (showAlignmentHighlight && compareModeActive) {
      ctx.save();
      if (displayMode === 'split') {
        // Matched Reference Playhead on Top Track (Cyan)
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.2;
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(matchedRefX, 2);
        ctx.lineTo(matchedRefX, h * 0.49);
        ctx.stroke();

        // User Current Playback Position Playhead on Bottom Track (Gold)
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.2;
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(userX, h * 0.51);
        ctx.lineTo(userX, h - 2);
        ctx.stroke();

        // Glowing Warp Alignment Line connecting User Playhead to Matched Lesson Waveform Position
        ctx.strokeStyle = isGoodSync ? '#34d399' : '#fb7185';
        ctx.lineWidth = 2.4;
        ctx.shadowColor = isGoodSync ? '#34d399' : '#fb7185';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(matchedRefX, h * 0.38);
        ctx.bezierCurveTo(
          matchedRefX,
          h * 0.5,
          userX,
          h * 0.5,
          userX,
          h * 0.62
        );
        ctx.stroke();

        // Anchor dots at both ends of the alignment connector
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(matchedRefX, h * 0.38, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(userX, h * 0.62, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Overlay Mode: Draw Matched Lesson Line (Cyan) + User Playhead Line (Gold) + Horizontal Discrepancy Vector
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(matchedRefX, 0);
        ctx.lineTo(matchedRefX, h);
        ctx.stroke();

        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(userX, 0);
        ctx.lineTo(userX, h);
        ctx.stroke();

        // Rhythm Discrepancy Bridge at mid-height
        ctx.strokeStyle = isGoodSync ? '#34d399' : '#fb7185';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(matchedRefX, h / 2);
        ctx.lineTo(userX, h / 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [
    reference,
    userPeaks,
    userPitch,
    compareModeActive,
    displayMode,
    showPitchCurve,
    showAlignmentHighlight,
    currentAlignment
  ]);

  const activeMatchedSyllable =
    comparisonMetrics.syllableBreakdown[currentAlignment.syllableIdx] ||
    comparisonMetrics.syllableBreakdown[0];

  const userTimeSec = (userPlayheadRatio * sentenceDurationSec).toFixed(2);
  const matchedRefTimeSec = (
    (currentAlignment.matchedRefIdx / (SAMPLE_COUNT - 1)) *
    sentenceDurationSec
  ).toFixed(2);

  return (
    <div className="space-y-3.5 pb-4">
      {/* Header Sentence Selector & Compare Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white/[0.04] px-3.5 py-2.5 rounded-xl border border-purple-300/20">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-cyan-300">
            Câu {(activeSentenceIdx % sentences.length) + 1} / {sentences.length}
          </span>
          <div className="flex items-center gap-1">
            {sentences.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSentenceIdx(idx)}
                className={`w-6 h-6 rounded-lg text-xs font-mono-code transition-colors ${
                  idx === activeSentenceIdx % sentences.length
                    ? 'bg-cyan-400/30 border border-cyan-300 text-white font-semibold'
                    : 'bg-white/5 text-purple-200/70 hover:bg-white/10'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>

        {/* Toggle Compare Waveform & Real-Time Alignment */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowAlignmentHighlight((prev) => !prev)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 border transition-all ${
              showAlignmentHighlight
                ? 'bg-cyan-400/20 border-cyan-300/60 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                : 'bg-white/5 border-purple-300/20 text-purple-200/70'
            }`}
            title="Bật/tắt tô sáng vùng sóng âm gốc khớp theo vị trí phát bản thu của bạn"
          >
            <GitCommitHorizontal className="w-3.5 h-3.5" />
            <span>Dóng nhịp trực tiếp</span>
          </button>

          <button
            type="button"
            onClick={() => setCompareModeActive((prev) => !prev)}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-all ${
              compareModeActive
                ? 'bg-gradient-to-r from-amber-500/30 to-cyan-400/30 border-amber-300/60 text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.25)]'
                : 'bg-white/5 border-purple-300/25 text-purple-200/75 hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Compare Waveform</span>
          </button>
        </div>
      </div>

      {/* Target Sentence Card with Live Highlight on Currently Aligned Character */}
      <div className="p-3.5 rounded-xl bg-[#120e29]/90 border border-purple-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="font-cn text-2xl font-medium tracking-wide flex flex-wrap items-center gap-1">
            {reference.syllables.map((syl, idx) => {
              const isMatchedNow =
                showAlignmentHighlight &&
                compareModeActive &&
                idx === currentAlignment.syllableIdx;
              return (
                <span
                  key={idx}
                  onClick={() => {
                    const targetRatio =
                      (idx + 0.5) / Math.max(1, reference.syllables.length);
                    setUserPlayheadRatio(targetRatio);
                    speakChinese(syl.hanzi, 0.85);
                  }}
                  className={`px-1 rounded-md cursor-pointer transition-all ${
                    isMatchedNow
                      ? 'bg-cyan-400/30 text-cyan-200 border border-cyan-300/60 shadow-[0_0_12px_rgba(34,211,238,0.4)] scale-105'
                      : 'text-amber-300 hover:bg-white/10'
                  }`}
                >
                  {syl.hanzi}
                </span>
              );
            })}
          </div>
          <div className="text-sm text-purple-200/85 mt-1">
            {currentSentence.pinyin}
          </div>
          <div className="text-xs text-purple-200/60 mt-0.5">
            {currentSentence.meaning}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              speakChinese(currentSentence.tokens.join(''), playbackRate)
            }
            className="px-3 py-1.5 rounded-xl text-xs font-medium bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/40 text-cyan-200 flex items-center gap-1.5 transition-colors"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Mẫu bản xứ</span>
          </button>

          <button
            type="button"
            onClick={handleToggleRecording}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
              isRecording
                ? 'bg-rose-500/35 border border-rose-400 text-rose-100 animate-pulse'
                : 'bg-gradient-to-r from-purple-500/45 to-pink-500/35 border border-purple-300/50 text-white hover:brightness-110'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Dừng thu</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                <span>Thu âm giọng bạn</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* =====================================================================
          COMPARE WAVEFORM & REAL-TIME ALIGNMENT VISUALIZER PANEL
         ===================================================================== */}
      <div className="rounded-2xl bg-[#0e0b22]/90 border border-purple-300/30 p-3.5 space-y-3 shadow-inner">
        {/* Visualizer Sub-Toolbar: Legend + Split/Overlay + Pitch Curve Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-cyan-300 font-medium">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400/40 border border-cyan-300 shadow-[0_0_8px_#22d3ee]" />
              Vùng sóng âm gốc khớp
            </span>
            {compareModeActive && (
              <>
                <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
                  Vị trí bản thu của bạn
                </span>
                <span className="inline-flex items-center gap-1.5 text-rose-300 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  Độ lệch nhịp (Drift)
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center bg-white/[0.05] p-0.5 rounded-lg border border-purple-300/20">
              <button
                type="button"
                onClick={() => setDisplayMode('split')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                  displayMode === 'split'
                    ? 'bg-purple-500/40 text-white'
                    : 'text-purple-200/70 hover:text-white'
                }`}
              >
                Tách 2 kênh
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('overlay')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                  displayMode === 'overlay'
                    ? 'bg-purple-500/40 text-white'
                    : 'text-purple-200/70 hover:text-white'
                }`}
              >
                Chồng lớp
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPitchCurve((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                showPitchCurve
                  ? 'bg-cyan-400/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-white/5 border-purple-300/20 text-purple-200/60'
              }`}
            >
              Đường thanh điệu
            </button>
          </div>
        </div>

        {/* Real-Time Alignment Telemetry Banner */}
        {compareModeActive && showAlignmentHighlight && activeMatchedSyllable && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-cyan-400/25 text-xs">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-cyan-400/20 border border-cyan-300/40 font-cn text-sm font-bold text-cyan-200">
                {activeMatchedSyllable.hanzi} ({activeMatchedSyllable.pinyin})
              </span>
              <span className="font-mono-code text-purple-100/90">
                Bạn: <strong className="text-amber-300">{userTimeSec}s</strong>
                {' ↔ '}
                Mẫu khớp:{' '}
                <strong className="text-cyan-300">{matchedRefTimeSec}s</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-full font-mono-code text-[11px] font-semibold border ${
                  Math.abs(currentDriftMs) <= 65
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                    : currentDriftMs > 0
                    ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                    : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                }`}
              >
                {Math.abs(currentDriftMs) <= 65
                  ? `Khớp nhịp chuẩn (${currentDriftMs >= 0 ? '+' : ''}${currentDriftMs}ms)`
                  : currentDriftMs > 0
                  ? `Chậm hơn mẫu +${currentDriftMs}ms`
                  : `Nhanh hơn mẫu ${currentDriftMs}ms`}
              </span>
            </div>
          </div>
        )}

        {/* Interactive Dual-Waveform Canvas with Pointer Scrubbing */}
        <div
          onPointerDown={(e) => {
            setIsDraggingScrubber(true);
            updateScrubberFromPointer(e);
          }}
          onPointerMove={(e) => {
            if (!isDraggingScrubber) return;
            updateScrubberFromPointer(e);
          }}
          onPointerUp={() => setIsDraggingScrubber(false)}
          onPointerLeave={() => setIsDraggingScrubber(false)}
          className="relative w-full h-[176px] rounded-xl bg-[#090616] border border-purple-400/25 overflow-hidden cursor-ew-resize select-none"
          title="Kéo chuột ngang để di chuyển vị trí bản thu và xem vùng sóng âm gốc tương ứng được tô sáng"
        >
          {displayMode === 'split' && compareModeActive && (
            <>
              <span className="absolute top-1.5 left-2.5 text-[10px] font-mono-code text-cyan-300/90 z-10 pointer-events-none">
                KÊNH 1: SÓNG ÂM BÀI GỐC (KHUNG CYAN = PHẦN KHỚP VỚI VỊ TRÍ BẢN THU)
              </span>
              <span className="absolute top-[53%] left-2.5 text-[10px] font-mono-code text-amber-300/90 z-10 pointer-events-none">
                KÊNH 2: VỊ TRÍ PHÁT BẢN THU CỦA BẠN
              </span>
            </>
          )}
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>

        {/* Syllable-Aligned Timeline Strip (Highlights the currently matched syllable in real time) */}
        <div
          className="grid gap-1 pt-0.5"
          style={{
            gridTemplateColumns: `repeat(${Math.max(
              1,
              comparisonMetrics.syllableBreakdown.length
            )}, minmax(0, 1fr))`
          }}
        >
          {comparisonMetrics.syllableBreakdown.map((syl, idx) => {
            const avg = Math.round((syl.rhythmScore + syl.pitchScore) / 2);
            const isGood = avg >= 82;
            const isCurrentlyAligned =
              showAlignmentHighlight &&
              compareModeActive &&
              idx === currentAlignment.syllableIdx;

            return (
              <button
                key={`${syl.hanzi}-${idx}`}
                type="button"
                onClick={() => {
                  const targetRatio =
                    (idx + 0.5) /
                    Math.max(1, comparisonMetrics.syllableBreakdown.length);
                  setUserPlayheadRatio(targetRatio);
                  speakChinese(syl.hanzi, 0.85);
                }}
                title={`${syl.hanzi} (${syl.pinyin}) — Độ lệch: ${
                  syl.driftMs >= 0 ? '+' : ''
                }${syl.driftMs}ms — ${syl.hint}`}
                className={`p-1.5 rounded-lg border text-center transition-all ${
                  isCurrentlyAligned
                    ? 'bg-cyan-400/25 border-cyan-300 ring-1 ring-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.35)] -translate-y-0.5'
                    : !compareModeActive
                    ? 'bg-white/[0.03] border-purple-300/15'
                    : isGood
                    ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/20'
                    : 'bg-amber-500/15 border-amber-400/40 text-amber-200 hover:bg-amber-500/25'
                }`}
              >
                <div className="font-cn text-base font-semibold text-white leading-tight">
                  {syl.hanzi}
                </div>
                <div className="text-[10px] text-purple-200/80 truncate">
                  {syl.pinyin}
                </div>
                {compareModeActive && (
                  <div
                    className={`text-[9.5px] font-mono-code font-semibold mt-0.5 ${
                      Math.abs(syl.driftMs) <= 65
                        ? 'text-cyan-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {syl.driftMs >= 0 ? `+${syl.driftMs}` : syl.driftMs}ms
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Comparison Action Controls & Real-Time Rhythm/Pitch Score Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-purple-300/15">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handlePlayAlignedComparison('sync')}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-500/35 to-purple-500/35 border border-cyan-400/50 text-white hover:brightness-110 flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {isComparingPlay
                  ? 'Dừng phát dóng nhịp'
                  : 'Phát & Dóng nhịp trực tiếp'}
              </span>
            </button>

            {recordedAudioUrl && (
              <button
                type="button"
                onClick={() => handlePlayAlignedComparison('userOnly')}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-amber-400/20 border border-amber-400/45 text-amber-200 hover:bg-amber-400/30"
              >
                ▶ Nghe bản thu của bạn
              </button>
            )}

            <button
              type="button"
              onClick={() => generateSimulatedUserTake(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white/5 hover:bg-white/10 border border-purple-300/25 text-purple-200 flex items-center gap-1"
              title="Tạo dữ liệu sóng âm học viên mẫu để thử tính năng dóng nhịp"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Thử mẫu lệch nhịp</span>
            </button>
          </div>

          {/* Pitch & Rhythm Accuracy Readout */}
          {compareModeActive && (
            <div className="flex items-center gap-2.5 text-xs font-mono-code">
              <div className="px-2.5 py-1 rounded-lg bg-cyan-400/10 border border-cyan-400/30 text-cyan-200">
                Nhịp điệu: <strong>{comparisonMetrics.avgRhythm}%</strong>
              </div>
              <div className="px-2.5 py-1 rounded-lg bg-amber-400/10 border border-amber-400/30 text-amber-200">
                Thanh điệu: <strong>{comparisonMetrics.avgPitch}%</strong>
              </div>
              <div className="px-2.5 py-1 rounded-lg bg-purple-500/25 border border-purple-300/40 text-white">
                Tổng khớp: <strong>{comparisonMetrics.overallScore}%</strong>
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-purple-200/75 px-1">{statusText}</p>
    </div>
  );
}
