import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Clock,
  Eraser,
  FileAudio,
  FileText,
  Folder,
  FolderOpen,
  HelpCircle,
  Highlighter,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Mic,
  Minimize2,
  MoreHorizontal,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X
} from 'lucide-react';
import {
  EMPTY_LESSON_PLACEHOLDER,
  generateAutoPinyin,
  INITIAL_LESSONS,
  INITIAL_VOCAB,
  LessonAsset,
  LessonItem,
  MINI_DICT,
  parseSrtOrTxtToSentences,
  segmentChineseText,
  sentencesToRawTranscript,
  TimelineMark,
  TranscriptSentence,
  VocabItem
} from './data/xingListenData';
import ShadowingWorkspace from './components/ShadowingWorkspace';
import LessonEditorModal from './components/LessonEditorModal';

type MainView = 'library' | 'studio' | 'vocab';
type StudioMode = 'transcript' | 'dictation' | 'shadowing';
type DrawTool = 'none' | 'pen' | 'highlighter' | 'calligraphy';

interface WordPopoverState {
  visible: boolean;
  word: string;
  pinyin: string;
  meaning: string;
  level: string;
  x: number;
  y: number;
}

const STORAGE_KEYS = {
  LESSONS: 'xinglisten_lessons_v3',
  VOCAB: 'xinglisten_vocab_v3'
};

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

export default function App() {
  // Navigation & Primary State
  const [activeView, setActiveView] = useState<MainView>('library');
  const [lessons, setLessons] = useState<LessonItem[]>(() => {
    try {
      localStorage.removeItem('xinglisten_lessons_v1');
      localStorage.removeItem('xinglisten_lessons_v2');
      const saved = localStorage.getItem(STORAGE_KEYS.LESSONS);
      return saved ? JSON.parse(saved) : INITIAL_LESSONS;
    } catch {
      return INITIAL_LESSONS;
    }
  });
  const [vocabList, setVocabList] = useState<VocabItem[]>(() => {
    try {
      localStorage.removeItem('xinglisten_vocab_v1');
      localStorage.removeItem('xinglisten_vocab_v2');
      const saved = localStorage.getItem(STORAGE_KEYS.VOCAB);
      return saved ? JSON.parse(saved) : INITIAL_VOCAB;
    } catch {
      return INITIAL_VOCAB;
    }
  });

  const [currentLessonId, setCurrentLessonId] = useState<string>('');
  const currentLesson =
    lessons.find((l) => l.id === currentLessonId) ||
    lessons[0] ||
    EMPTY_LESSON_PLACEHOLDER;

  // Audio Player State
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [voiceBoost, setVoiceBoost] = useState<boolean>(false);
  const [abLoop, setAbLoop] = useState<{
    active: boolean;
    a: number | null;
    b: number | null;
  }>({ active: false, a: null, b: null });
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>(() =>
    Array.from(
      { length: 110 },
      (_, i) =>
        0.18 +
        Math.abs(Math.sin(i * 0.28) * Math.cos(i * 0.14)) * 0.78
    )
  );

  // Screen 1: Library Filters
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyWithMarks, setOnlyWithMarks] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);

  // Screen 2: Studio Workspace State
  const [studioMode, setStudioMode] = useState<StudioMode>('transcript');
  const [layers, setLayers] = useState({
    hanzi: true,
    pinyin: true,
    meaning: true,
    blur: false
  });
  const [drawTool, setDrawTool] = useState<DrawTool>('none');
  const [showHandwritingDemo, setShowHandwritingDemo] =
    useState<boolean>(false);
  const [dictationIndex, setDictationIndex] = useState<number>(0);
  const [dictationInput, setDictationInput] = useState<string>('');
  const [dictationFeedback, setDictationFeedback] = useState<{
    checked: boolean;
    revealed: boolean;
    score: number;
    chars: Array<{ char: string; status: 'ok' | 'wrong' | 'miss' }>;
  } | null>(null);

  // Unified Lesson Create / Edit Modal State
  const [isLessonEditorOpen, setIsLessonEditorOpen] = useState<boolean>(false);
  const [editingLessonItem, setEditingLessonItem] =
    useState<LessonItem | null>(null);

  // Inline Sentence Edit / Add inside Studio Left Panel
  const [editingSentenceId, setEditingSentenceId] = useState<string | null>(
    null
  );
  const [editSentHanzi, setEditSentHanzi] = useState<string>('');
  const [editSentPinyin, setEditSentPinyin] = useState<string>('');
  const [editSentMeaning, setEditSentMeaning] = useState<string>('');
  const [isAddingSentenceInline, setIsAddingSentenceInline] =
    useState<boolean>(false);
  const [newSentHanzi, setNewSentHanzi] = useState<string>('');
  const [newSentPinyin, setNewSentPinyin] = useState<string>('');
  const [newSentMeaning, setNewSentMeaning] = useState<string>('');
  const [docPanelSize, setDocPanelSize] = useState<'normal' | 'wide' | 'full'>(
    'wide'
  );
  const [fullscreenAsset, setFullscreenAsset] = useState<LessonAsset | null>(
    null
  );

  // Rich Notes & Attachments
  const [noteAttachments, setNoteAttachments] = useState<
    Array<{ id: string; name: string; url: string }>
  >([]);
  const [newChipText, setNewChipText] = useState<string>('');
  const [showQuickChipInput, setShowQuickChipInput] = useState<boolean>(false);

  // Shadowing Recorder State
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordingStatus, setRecordingStatus] = useState<string>(
    'Nhấn "Bắt đầu thu âm" để đọc theo câu mẫu và đối chiếu thanh điệu.'
  );

  // Screen 3: Vocabulary & Flashcard SRS State
  const [vocabCategory, setVocabCategory] = useState<string>('all');
  const [activeFlashcardIdx, setActiveFlashcardIdx] = useState<number>(0);
  const [isAddVocabOpen, setIsAddVocabOpen] = useState<boolean>(false);
  const [newVocabForm, setNewVocabForm] = useState({
    hanzi: '',
    pinyin: '',
    meaning: '',
    level: 'HSK 3' as 'HSK 3' | 'HSK 4'
  });

  // Modals, Popover & Toast
  const [wordPopover, setWordPopover] = useState<WordPopoverState>({
    visible: false,
    word: '',
    pinyin: '',
    meaning: '',
    level: 'HSK 3',
    x: 0,
    y: 0
  });
  const [isBookmarkModalOpen, setIsBookmarkModalOpen] =
    useState<boolean>(false);
  const [bookmarkNoteInput, setBookmarkNoteInput] = useState<string>('');
  const [bookmarkColorInput, setBookmarkColorInput] = useState<
    'gold' | 'cyan' | 'danger'
  >('gold');
  const [isHotkeysOpen, setIsHotkeysOpen] = useState<boolean>(false);
  const [isImportLinkModalOpen, setIsImportLinkModalOpen] =
    useState<boolean>(false);
  const [importLinkTitle, setImportLinkTitle] = useState<string>('');
  const [importLinkScript, setImportLinkScript] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const boostFilterRef = useRef<BiquadFilterNode | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const richNoteRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const studioQuickAssetInputRef = useRef<HTMLInputElement | null>(null);
  const noteImageInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const lastSpokenIdxRef = useRef<number>(-1);

  // Save to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LESSONS, JSON.stringify(lessons));
    } catch {
      // ignore quota errors
    }
  }, [lessons]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VOCAB, JSON.stringify(vocabList));
    } catch {
      // ignore quota errors
    }
  }, [vocabList]);

  // Sync rich text note content when switching lessons
  useEffect(() => {
    if (richNoteRef.current && currentLesson) {
      richNoteRef.current.innerHTML = currentLesson.noteHtml;
    }
  }, [currentLessonId, activeView]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // Chinese TTS Helper
  const speakChinese = (text: string, rate = playbackRate) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.rate = Math.min(2.0, Math.max(0.5, rate));
    window.speechSynthesis.speak(utter);
  };

  // Web Audio API Voice Boost
  const ensureAudioContext = () => {
    if (audioCtxRef.current || !audioRef.current) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audioRef.current);
    const filter = ctx.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = 1800;
    filter.Q.value = 1.2;
    filter.gain.value = voiceBoost ? 7 : 0;
    source.connect(filter);
    filter.connect(ctx.destination);
    audioCtxRef.current = ctx;
    boostFilterRef.current = filter;
  };

  // Simulated + Real Audio Playback Engine
  useEffect(() => {
    if (!isPlaying) {
      if ('speechSynthesis' in window && !currentLesson.audioUrl) {
        window.speechSynthesis.cancel();
      }
      return;
    }

    if (currentLesson.audioUrl && audioRef.current) {
      ensureAudioContext();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume();
      }
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.play().catch(() => {
        setIsPlaying(false);
        showToast('Hãy nhấn Play lần nữa để trình duyệt phát âm thanh.');
      });
      return;
    }

    // Simulated playback synced with Web Speech API zh-CN
    const interval = setInterval(() => {
      setCurrentTime((prev) => {
        let next = prev + 0.25 * playbackRate;
        if (abLoop.active && abLoop.a !== null && abLoop.b !== null) {
          if (next >= abLoop.b) {
            lastSpokenIdxRef.current = -1;
            return abLoop.a;
          }
        }
        if (next >= currentLesson.duration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
    }, 250);

    return () => clearInterval(interval);
  }, [isPlaying, playbackRate, currentLesson.audioUrl, currentLesson.duration, abLoop]);

  // Trigger Chinese Speech when simulated playback enters a sentence
  useEffect(() => {
    if (!isPlaying || currentLesson.audioUrl) return;
    const idx = currentLesson.sentences.findIndex(
      (s) => currentTime >= s.start && currentTime < s.end
    );
    if (idx !== -1 && idx !== lastSpokenIdxRef.current) {
      lastSpokenIdxRef.current = idx;
      speakChinese(currentLesson.sentences[idx].tokens.join(''), playbackRate);
    }
  }, [currentTime, isPlaying, currentLesson, playbackRate]);

  // Draw Bottom Waveform Canvas
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio || 1;
    const w = parent.clientWidth || 500;
    const h = parent.clientHeight || 42;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Center horizontal baseline glow
    const lineGrad = ctx.createLinearGradient(0, 0, w, 0);
    lineGrad.addColorStop(0, 'rgba(192, 132, 252, 0.1)');
    lineGrad.addColorStop(0.5, 'rgba(244, 114, 182, 0.45)');
    lineGrad.addColorStop(1, 'rgba(34, 211, 238, 0.15)');
    ctx.fillStyle = lineGrad;
    ctx.fillRect(0, h / 2 - 0.5, w, 1);

    const peaks = waveformPeaks;
    const progressRatio = currentLesson.duration
      ? Math.min(1, Math.max(0, currentTime / currentLesson.duration))
      : 0;
    const barSlot = w / peaks.length;

    peaks.forEach((amp, i) => {
      const ratio = i / peaks.length;
      // Taper ends so it looks like the glowing cosmic waveform in the mockup
      const envelope = Math.sin(ratio * Math.PI);
      const barH = Math.max(3, amp * envelope * (h - 6));
      const x = i * barSlot;
      const y = (h - barH) / 2;

      if (ratio <= progressRatio) {
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, '#c084fc');
        grad.addColorStop(0.45, '#f472b6');
        grad.addColorStop(1, '#22d3ee');
        ctx.fillStyle = grad;
      } else {
        const futureGrad = ctx.createLinearGradient(0, 0, w, 0);
        futureGrad.addColorStop(0, 'rgba(192, 132, 252, 0.35)');
        futureGrad.addColorStop(0.6, 'rgba(168, 85, 247, 0.32)');
        futureGrad.addColorStop(1, 'rgba(34, 211, 238, 0.35)');
        ctx.fillStyle = futureGrad;
      }

      ctx.beginPath();
      ctx.roundRect(x + 1, y, Math.max(1.8, barSlot - 2.2), barH, 2);
      ctx.fill();
    });
  }, [currentTime, currentLesson.duration, waveformPeaks, activeView]);

  // Keyboard Shortcuts (Space, Alt+Arrows, Ctrl+B, Up/Down)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName || '';
      const isEditable =
        ['INPUT', 'TEXTAREA'].includes(activeTag) ||
        (document.activeElement as HTMLElement)?.isContentEditable;

      if (e.code === 'Space' && !isEditable) {
        e.preventDefault();
        togglePlayPause();
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        seekTo(currentTime - 3);
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + 3);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setBookmarkNoteInput('Ghi chú nhanh tại mốc ' + formatTime(currentTime));
        setIsBookmarkModalOpen(true);
      } else if (!isEditable && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const delta = e.key === 'ArrowUp' ? 0.1 : -0.1;
        const nextRate = Math.min(
          2.0,
          Math.max(0.5, Number((playbackRate + delta).toFixed(1)))
        );
        setPlaybackRate(nextRate);
        showToast(`Tốc độ phát: ${nextRate.toFixed(1)}x`);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentTime, isPlaying, playbackRate]);

  const togglePlayPause = (force?: boolean) => {
    const next = typeof force === 'boolean' ? force : !isPlaying;
    // If starting from 01:23 default on a 30s sample transcript, jump to 0 if needed so user immediately hears sentence 1
    if (
      next &&
      !currentLesson.audioUrl &&
      currentTime >
        (currentLesson.sentences[currentLesson.sentences.length - 1]?.end || 30)
    ) {
      setCurrentTime(0);
    }
    lastSpokenIdxRef.current = -1;
    setIsPlaying(next);
    if (!next && audioRef.current) {
      audioRef.current.pause();
    }
  };

  const seekTo = (sec: number) => {
    const clamped = Math.max(0, Math.min(currentLesson.duration, sec));
    setCurrentTime(clamped);
    lastSpokenIdxRef.current = -1;
    if (currentLesson.audioUrl && audioRef.current) {
      audioRef.current.currentTime = clamped;
    }
  };

  const handleSelectLesson = (lessonId: string, openStudio = false) => {
    setCurrentLessonId(lessonId);
    const target = lessons.find((l) => l.id === lessonId);
    if (target) {
      setCurrentTime(target.marks[0]?.time || 0);
      setIsPlaying(false);
      setDictationIndex(0);
      setDictationInput('');
      setDictationFeedback(null);
    }
    if (openStudio) {
      setActiveView('studio');
    }
  };

  const openCreateLessonModal = () => {
    setEditingLessonItem(null);
    setIsLessonEditorOpen(true);
  };

  const openEditLessonModal = (lesson: LessonItem) => {
    if (lesson.id === 'empty') {
      openCreateLessonModal();
      return;
    }
    setEditingLessonItem(lesson);
    setIsLessonEditorOpen(true);
  };

  const handleSaveLessonFromModal = (
    savedLesson: LessonItem,
    decodedPeaks?: number[]
  ) => {
    if (decodedPeaks && decodedPeaks.length > 0) {
      setWaveformPeaks(decodedPeaks);
    }
    setLessons((prev) => {
      const exists = prev.some((l) => l.id === savedLesson.id);
      if (exists) {
        return prev.map((l) => (l.id === savedLesson.id ? savedLesson : l));
      }
      return [savedLesson, ...prev];
    });
    setCurrentLessonId(savedLesson.id);
    setIsLessonEditorOpen(false);
    setEditingLessonItem(null);
    setActiveView('studio');
    showToast(
      editingLessonItem
        ? `Đã cập nhật bài học "${savedLesson.title}"!`
        : `Đã tạo bài học "${savedLesson.title}" và mở không gian học!`
    );
  };

  // Real Multi-File Upload (MP3 / WAV + PDF + Image + SRT / TXT simultaneously)
  const handleFilesAdded = async (
    fileList: FileList | null,
    attachToCurrent = false
  ) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    const audioFile = files.find(
      (f) =>
        f.type.startsWith('audio/') ||
        /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(f.name)
    );
    const subFiles = files.filter((f) => /\.(srt|txt|vtt)$/i.test(f.name));
    const pdfAndImgFiles = files.filter(
      (f) =>
        f.type === 'application/pdf' ||
        f.type.startsWith('image/') ||
        /\.(pdf|png|jpg|jpeg|webp|gif)$/i.test(f.name)
    );

    const newAssets: LessonAsset[] = pdfAndImgFiles.map((f) => {
      const isPdf =
        f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
      return {
        id: `${isPdf ? 'pdf' : 'img'}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}`,
        type: isPdf ? 'pdf' : 'image',
        name: f.name,
        url: URL.createObjectURL(f)
      };
    });

    let combinedRawText = '';
    for (const sf of subFiles) {
      const t = await sf.text();
      if (t.trim()) {
        combinedRawText = combinedRawText
          ? `${combinedRawText}\n${t.trim()}`
          : t.trim();
      }
    }
    const parsedSentences = combinedRawText
      ? parseSrtOrTxtToSentences(combinedRawText)
      : [];

    // If attaching directly to the currently open lesson in Studio ("pdf, đề, ảnh" panel)
    if (attachToCurrent && currentLesson.id !== 'empty') {
      let replacementAudioUrl = currentLesson.audioUrl;
      let replacementAudioName = currentLesson.audioFileName;
      let replacementDuration = currentLesson.duration;

      if (audioFile) {
        replacementAudioUrl = URL.createObjectURL(audioFile);
        replacementAudioName = audioFile.name;
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          if (AudioCtx) {
            const tempCtx = new AudioCtx();
            const arrayBuf = await audioFile.arrayBuffer();
            const audioBuf = await tempCtx.decodeAudioData(arrayBuf);
            replacementDuration = Math.max(10, Math.round(audioBuf.duration));
            const channelData = audioBuf.getChannelData(0);
            const samples = 110;
            const step = Math.floor(channelData.length / samples);
            const peaks: number[] = [];
            for (let i = 0; i < samples; i++) {
              let max = 0;
              for (let j = 0; j < step; j++) {
                const val = Math.abs(channelData[i * step + j] || 0);
                if (val > max) max = val;
              }
              peaks.push(Math.max(0.12, max));
            }
            setWaveformPeaks(peaks);
            await tempCtx.close();
          }
        } catch {
          // ignore decode error
        }
      }

      setLessons((prev) =>
        prev.map((l) => {
          if (l.id !== currentLesson.id) return l;
          const updatedAssets = [...(l.assets || []), ...newAssets];
          const updatedSentences =
            parsedSentences.length > 0
              ? [...l.sentences, ...parsedSentences]
              : l.sentences;
          const pdfCount = updatedAssets.filter((a) => a.type === 'pdf').length;
          const imgCount = updatedAssets.filter(
            (a) => a.type === 'image'
          ).length;
          const nextTags: Array<{
            label: string;
            color: 'gold' | 'cyan' | 'pink';
          }> = [];
          if (replacementAudioUrl)
            nextTags.push({ label: 'MP3', color: 'cyan' });
          if (pdfCount > 0)
            nextTags.push({ label: `${pdfCount} PDF`, color: 'gold' });
          if (imgCount > 0)
            nextTags.push({ label: `${imgCount} Ảnh`, color: 'gold' });
          if (updatedSentences.length > 0) {
            nextTags.push({
              label: `${updatedSentences.length} câu văn bản`,
              color: 'cyan'
            });
          }
          return {
            ...l,
            audioUrl: replacementAudioUrl,
            audioFileName: replacementAudioName,
            duration: replacementDuration,
            assets: updatedAssets,
            tags: nextTags,
            sentences: updatedSentences,
            rawTranscript: sentencesToRawTranscript(updatedSentences)
          };
        })
      );
      showToast(
        `Đã thêm ${
          newAssets.length > 0 ? `${newAssets.length} tài liệu (PDF/Ảnh)` : ''
        } ${
          parsedSentences.length > 0
            ? `${parsedSentences.length} câu văn bản`
            : ''
        } vào khung tài liệu!`
      );
      return;
    }

    // Create a brand new lesson with all uploaded files (MP3 + PDF + Images + SRT/TXT)
    let audioUrl: string | null = null;
    let decodedDuration = Math.max(60, parsedSentences.length * 7);

    if (audioFile) {
      audioUrl = URL.createObjectURL(audioFile);
      decodedDuration = 180;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const tempCtx = new AudioCtx();
          const arrayBuf = await audioFile.arrayBuffer();
          const audioBuf = await tempCtx.decodeAudioData(arrayBuf);
          decodedDuration = Math.max(10, Math.round(audioBuf.duration));
          const channelData = audioBuf.getChannelData(0);
          const samples = 110;
          const step = Math.floor(channelData.length / samples);
          const peaks: number[] = [];
          for (let i = 0; i < samples; i++) {
            let max = 0;
            for (let j = 0; j < step; j++) {
              const val = Math.abs(channelData[i * step + j] || 0);
              if (val > max) max = val;
            }
            peaks.push(Math.max(0.12, max));
          }
          setWaveformPeaks(peaks);
          await tempCtx.close();
        }
      } catch {
        // fallback waveform peaks if browser codec fails
      }
    }

    const baseName = (
      audioFile?.name ||
      pdfAndImgFiles[0]?.name ||
      subFiles[0]?.name ||
      'Bài học mới'
    ).replace(/\.[^.]+$/, '');

    const pdfCount = newAssets.filter((a) => a.type === 'pdf').length;
    const imgCount = newAssets.filter((a) => a.type === 'image').length;
    const autoTags: Array<{ label: string; color: 'gold' | 'cyan' | 'pink' }> =
      [];
    if (audioUrl) autoTags.push({ label: 'MP3', color: 'cyan' });
    if (pdfCount > 0) autoTags.push({ label: `${pdfCount} PDF`, color: 'gold' });
    if (imgCount > 0) autoTags.push({ label: `${imgCount} Ảnh`, color: 'gold' });
    if (parsedSentences.length > 0) {
      autoTags.push({
        label: `${parsedSentences.length} câu văn bản`,
        color: 'cyan'
      });
    }

    const newId = `lesson-${Date.now()}`;
    const newLesson: LessonItem = {
      id: newId,
      title: baseName,
      folder: selectedFolder === 'all' ? 'hsk3-1-5' : selectedFolder,
      source: audioUrl ? 'MP3' : newAssets.length > 0 ? 'VIDEO' : 'SRT',
      tags: autoTags,
      status: 'unheard',
      progress: 0,
      duration: decodedDuration,
      dateAdded: 'Vừa thêm',
      isRecent: true,
      audioUrl,
      audioFileName: audioFile?.name || '',
      assets: newAssets,
      rawTranscript: combinedRawText,
      marks: [],
      sentences: parsedSentences,
      noteHtml: '',
      quickChips: []
    };

    setLessons((prev) => [newLesson, ...prev]);
    setCurrentLessonId(newId);
    setCurrentTime(0);
    setActiveView('studio');
    showToast(`Đã thêm bài học "${newLesson.title}" và mở không gian học!`);
  };

  const handleRemoveAssetFromCurrentLesson = (assetId: string) => {
    setLessons((prev) =>
      prev.map((l) => {
        if (l.id !== currentLesson.id) return l;
        const nextAssets = (l.assets || []).filter((a) => a.id !== assetId);
        return { ...l, assets: nextAssets };
      })
    );
    showToast('Đã xóa tệp đính kèm khỏi bài học.');
  };

  const handleDeleteSentenceFromCurrentLesson = (sentenceId: string) => {
    setLessons((prev) =>
      prev.map((l) => {
        if (l.id !== currentLesson.id) return l;
        const nextSentences = l.sentences.filter((s) => s.id !== sentenceId);
        return {
          ...l,
          sentences: nextSentences,
          rawTranscript: sentencesToRawTranscript(nextSentences)
        };
      })
    );
    showToast('Đã xóa câu văn bản khỏi bài học.');
  };

  const handleSaveEditedSentenceInline = (sentenceId: string) => {
    if (!editSentHanzi.trim()) return;
    const tokens = segmentChineseText(editSentHanzi.trim());
    const finalPinyin =
      editSentPinyin.trim() || generateAutoPinyin(tokens);
    setLessons((prev) =>
      prev.map((l) => {
        if (l.id !== currentLesson.id) return l;
        const nextSentences = l.sentences.map((s) =>
          s.id === sentenceId
            ? {
                ...s,
                tokens,
                pinyin: finalPinyin,
                meaning: editSentMeaning.trim()
              }
            : s
        );
        return {
          ...l,
          sentences: nextSentences,
          rawTranscript: sentencesToRawTranscript(nextSentences)
        };
      })
    );
    setEditingSentenceId(null);
    showToast('Đã lưu chỉnh sửa câu văn bản.');
  };

  const handleAddSentenceInline = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newSentHanzi.trim();
    if (!raw) return;

    const hasMultipleLines = raw.includes('\n');
    let addedSentences: TranscriptSentence[] = [];

    if (hasMultipleLines) {
      addedSentences = parseSrtOrTxtToSentences(raw);
    } else {
      const tokens = segmentChineseText(raw);
      const finalPinyin =
        newSentPinyin.trim() || generateAutoPinyin(tokens);
      const lastEnd =
        currentLesson.id === 'empty'
          ? 0
          : currentLesson.sentences[currentLesson.sentences.length - 1]?.end ||
            0;
      addedSentences = [
        {
          id: `sent-${Date.now()}`,
          start: lastEnd,
          end: lastEnd + 7,
          tokens,
          pinyin: finalPinyin,
          meaning: newSentMeaning.trim()
        }
      ];
    }

    if (currentLesson.id === 'empty') {
      const newLesson: LessonItem = {
        id: `lesson-${Date.now()}`,
        title: 'Bài học mới',
        folder: 'hsk3-1-5',
        source: 'SRT',
        tags: [
          {
            label: `${addedSentences.length} câu văn bản`,
            color: 'cyan'
          }
        ],
        status: 'unheard',
        progress: 0,
        duration: Math.max(60, addedSentences.length * 7),
        dateAdded: 'Vừa thêm',
        isRecent: true,
        audioUrl: null,
        assets: [],
        marks: [],
        sentences: addedSentences,
        rawTranscript: sentencesToRawTranscript(addedSentences),
        noteHtml: '',
        quickChips: []
      };
      setLessons((prev) => [newLesson, ...prev]);
      setCurrentLessonId(newLesson.id);
    } else {
      const lastEnd =
        currentLesson.sentences[currentLesson.sentences.length - 1]?.end || 0;
      const shiftedSentences = hasMultipleLines
        ? addedSentences.map((s, idx) => ({
            ...s,
            start: lastEnd + idx * 7,
            end: lastEnd + (idx + 1) * 7
          }))
        : addedSentences;
      setLessons((prev) =>
        prev.map((l) => {
          if (l.id !== currentLesson.id) return l;
          const nextSentences = [...l.sentences, ...shiftedSentences];
          return {
            ...l,
            sentences: nextSentences,
            rawTranscript: sentencesToRawTranscript(nextSentences)
          };
        })
      );
    }

    setNewSentHanzi('');
    setNewSentPinyin('');
    setNewSentMeaning('');
    setIsAddingSentenceInline(false);
    showToast('Đã thêm văn bản vào khung tài liệu!');
  };

  // Word Lookup Popover
  const handleWordClick = (
    word: string,
    e: React.MouseEvent<HTMLSpanElement>
  ) => {
    if (/^[，。？！、,.!?\s]$/.test(word)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const entry = MINI_DICT[word] || {
      pinyin: 'cíyǔ',
      meaning: 'Từ vựng trong bài khóa — Nhấn Lưu để thêm vào kho Flashcard SRS.',
      level: 'HSK 3'
    };

    setWordPopover({
      visible: true,
      word,
      pinyin: entry.pinyin,
      meaning: entry.meaning,
      level: entry.level || 'HSK 3',
      x: Math.min(window.innerWidth - 280, Math.max(16, rect.left)),
      y: Math.min(window.innerHeight - 180, rect.bottom + 8)
    });
    speakChinese(word, 0.9);
  };

  const handleSaveWordToVocab = () => {
    if (!wordPopover.word) return;
    const exists = vocabList.some((v) => v.hanzi === wordPopover.word);
    if (!exists) {
      const activeSent =
        currentLesson.sentences.find(
          (s) => currentTime >= s.start && currentTime < s.end
        ) || currentLesson.sentences[0];
      const newEntry: VocabItem = {
        id: `v-${Date.now()}`,
        hanzi: wordPopover.word,
        pinyin: wordPopover.pinyin,
        meaning: wordPopover.meaning,
        level: (wordPopover.level.includes('4') ? 'HSK 4' : 'HSK 3') as
          | 'HSK 3'
          | 'HSK 4',
        reps: 0,
        dueDate: 'Hôm nay',
        status: 'new',
        category: 'hsk3',
        contextTime: Math.floor(currentTime),
        contextEndTime: currentLesson.duration,
        lessonId: currentLesson.id,
        contextSentence: activeSent ? activeSent.tokens.join('') : ''
      };
      setVocabList((prev) => [newEntry, ...prev]);
    }
    setWordPopover((prev) => ({ ...prev, visible: false }));
    showToast(`Đã lưu từ "${wordPopover.word}" vào Kho Từ Vựng & Flashcard!`);
  };

  // Add Bookmark at current time
  const handleConfirmAddBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    const t = Math.floor(currentTime);
    const newMark: TimelineMark = {
      id: `bm-${Date.now()}`,
      time: t,
      color: bookmarkColorInput,
      title: formatTime(t),
      note:
        bookmarkNoteInput.trim() ||
        'Ghi chú tóm tắt tại mốc thời gian đang nghe...'
    };
    setLessons((prev) =>
      prev.map((l) =>
        l.id === currentLesson.id
          ? {
              ...l,
              marks: [...l.marks, newMark].sort((a, b) => a.time - b.time)
            }
          : l
      )
    );
    setIsBookmarkModalOpen(false);
    setBookmarkNoteInput('');
    showToast(`Đã ghim Bookmark tại mốc ${formatTime(t)}`);
  };

  // Canvas Freehand Drawing in Studio Split-Left
  const resizeDrawCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const parent = canvas.parentElement;
    if (
      canvas.width !== parent.clientWidth ||
      canvas.height !== parent.clientHeight
    ) {
      canvas.width = parent.clientWidth;
      canvas.height = Math.max(parent.clientHeight, parent.scrollHeight);
    }
  };

  useEffect(() => {
    if (activeView === 'studio') {
      setTimeout(resizeDrawCanvas, 60);
    }
  }, [activeView, drawTool]);

  const handlePointerDownCanvas = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (drawTool === 'none') return;
    resizeDrawCanvas();
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    isDrawingRef.current = true;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handlePointerMoveCanvas = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawingRef.current || drawTool === 'none') return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (drawTool === 'highlighter') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.lineWidth = 22;
      ctx.shadowBlur = 0;
    } else if (drawTool === 'calligraphy') {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4.5;
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 12;
    } else {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.8;
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 8;
    }

    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const handlePointerUpCanvas = () => {
    isDrawingRef.current = false;
  };

  const clearDrawCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setShowHandwritingDemo(false);
    showToast('Đã xóa lớp nét vẽ tay trên tài liệu.');
  };

  // Rich Text Formatting & Timestamp Chip Insertion
  const applyRichFormat = (command: string) => {
    document.execCommand(command, false);
    if (richNoteRef.current) {
      const html = richNoteRef.current.innerHTML;
      setLessons((prev) =>
        prev.map((l) => (l.id === currentLesson.id ? { ...l, noteHtml: html } : l))
      );
    }
  };

  const insertTimestampIntoNote = () => {
    const t = Math.floor(currentTime);
    const label = formatTime(t);
    if (richNoteRef.current) {
      const chipHtml = `&nbsp;<span class="note-ts-chip inline-flex items-center px-1.5 py-0.5 rounded bg-cyan-400/20 text-cyan-300 font-mono-code text-xs cursor-pointer" data-time="${t}">[${label}]</span>&nbsp;`;
      richNoteRef.current.innerHTML += chipHtml;
      const updated = richNoteRef.current.innerHTML;
      setLessons((prev) =>
        prev.map((l) =>
          l.id === currentLesson.id ? { ...l, noteHtml: updated } : l
        )
      );
      showToast(`Đã chèn mốc [${label}] vào khung ghi chú chính`);
    }
  };

  const handleRichNoteClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.dataset.time) {
      const sec = Number(target.dataset.time);
      seekTo(sec);
      togglePlayPause(true);
      showToast(`Đang phát từ mốc [${formatTime(sec)}]`);
    }
  };

  // Dictation Mode Check
  const handleCheckDictation = () => {
    const sent =
      currentLesson.sentences[dictationIndex] || currentLesson.sentences[0];
    if (!sent) return;
    const expected = sent.tokens.join('').replace(/[，。？！、\s,.!?]/g, '');
    const typed = dictationInput.replace(/[，。？！、\s,.!?]/g, '');
    const chars: Array<{ char: string; status: 'ok' | 'wrong' | 'miss' }> = [];
    let correct = 0;

    for (let i = 0; i < expected.length; i++) {
      if (typed[i] === expected[i]) {
        chars.push({ char: expected[i], status: 'ok' });
        correct++;
      } else if (!typed[i]) {
        chars.push({ char: expected[i], status: 'miss' });
      } else {
        chars.push({ char: typed[i], status: 'wrong' });
      }
    }
    const score = expected.length
      ? Math.round((correct / expected.length) * 100)
      : 0;
    setDictationFeedback({
      checked: true,
      revealed: false,
      score,
      chars
    });
  };

  // Shadowing Voice Recording
  const handleToggleRecordShadow = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, {
          type: 'audio/webm'
        });
        setRecordedUrl(URL.createObjectURL(blob));
        setRecordingStatus(
          'Đã thu âm xong! Nhấn "Nghe lại giọng bạn" để đối chiếu thanh điệu.'
        );
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingStatus('Đang thu âm giọng đọc tiếng Trung của bạn...');
    } catch {
      setRecordingStatus(
        'Trình duyệt chưa cấp quyền Micro. Bạn vẫn có thể nghe câu mẫu qua giọng đọc zh-CN.'
      );
    }
  };

  // Screen 3: Filtered Vocabulary & SRS Rating
  const filteredVocab = vocabList.filter((v) => {
    if (vocabCategory === 'all') return true;
    if (vocabCategory === 'due') return v.status === 'new';
    if (vocabCategory === 'learning') return v.status === 'learning';
    if (vocabCategory === 'mastered') return v.status === 'mastered';
    return v.category === vocabCategory;
  });

  const activeFlashcard =
    filteredVocab[activeFlashcardIdx % Math.max(1, filteredVocab.length)] ||
    vocabList[0];

  const handleSrsRate = (rating: 'again' | 'hard' | 'good') => {
    if (!activeFlashcard) return;
    const nextStatus =
      rating === 'again'
        ? 'new'
        : rating === 'hard'
        ? 'learning'
        : 'mastered';
    const nextDue =
      rating === 'again'
        ? '10 phút nữa'
        : rating === 'hard'
        ? 'Ngày mai'
        : '08/07/23';

    setVocabList((prev) =>
      prev.map((item) =>
        item.id === activeFlashcard.id
          ? {
              ...item,
              reps: item.reps + 1,
              status: nextStatus,
              dueDate: nextDue
            }
          : item
      )
    );
    setActiveFlashcardIdx((prev) => prev + 1);
    showToast(
      `Đã chấm "${activeFlashcard.hanzi}" — Lịch ôn tiếp theo: ${nextDue}`
    );
  };

  // Filtered Lessons for Screen 1
  const filteredLessons = lessons.filter((l) => {
    if (selectedFolder !== 'all' && l.folder !== selectedFolder) return false;
    if (selectedStatus !== 'all' && l.status !== selectedStatus) return false;
    if (onlyWithMarks && l.marks.length === 0) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const inTitle = l.title.toLowerCase().includes(q);
      const inSentences = l.sentences.some(
        (s) =>
          s.tokens.join('').toLowerCase().includes(q) ||
          s.pinyin.toLowerCase().includes(q) ||
          s.meaning.toLowerCase().includes(q)
      );
      if (!inTitle && !inSentences) return false;
    }
    return true;
  });

  const recentLessons = filteredLessons.filter((l) => l.isRecent).slice(0, 4);
  const libraryLessons = filteredLessons;

  // Cycle Playback Speed
  const cycleSpeed = () => {
    const steps = [0.75, 0.9, 1.0, 1.25, 1.5];
    const idx = steps.indexOf(playbackRate);
    const next = steps[(idx + 1) % steps.length];
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
    showToast(`Tốc độ phát: ${next}x (Giữ nguyên thanh điệu)`);
  };

  // Toggle A-B Loop
  const toggleAbLoop = () => {
    if (abLoop.active) {
      setAbLoop({ active: false, a: null, b: null });
      showToast('Đã tắt chế độ lặp đoạn A-B');
    } else {
      const a = Math.max(0, Math.floor(currentTime));
      const b = Math.min(currentLesson.duration, a + 12);
      setAbLoop({ active: true, a, b });
      seekTo(a);
      togglePlayPause(true);
      showToast(`Đang lặp đoạn A-B (${formatTime(a)} → ${formatTime(b)})`);
    }
  };

  return (
    <div className="relative w-full h-screen flex flex-col select-none overflow-hidden text-[#f5f3ff]">
      {/* Cosmic Nebula & Starfield Background */}
      <div className="cosmic-bg" aria-hidden="true">
        <div className="nebula nebula-1" />
        <div className="nebula nebula-2" />
        <div className="nebula nebula-3" />
        <div className="stars" />
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.pdf,image/*,.srt,.txt"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesAdded(e.target.files, false);
          e.target.value = '';
        }}
      />
      <input
        ref={studioQuickAssetInputRef}
        type="file"
        accept=".pdf,application/pdf,image/*,.srt,.txt,text/plain"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesAdded(e.target.files, true);
          e.target.value = '';
        }}
      />
      <input
        ref={noteImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const url = URL.createObjectURL(file);
          setNoteAttachments((prev) => [
            ...prev,
            { id: `att-${Date.now()}`, name: file.name, url }
          ]);
          showToast(`Đã đính kèm ảnh "${file.name}" vào ghi chú.`);
        }}
      />

      {/* Real HTML5 Audio Element */}
      <audio
        ref={audioRef}
        src={currentLesson.audioUrl || undefined}
        crossOrigin="anonymous"
        onTimeUpdate={() => {
          if (!audioRef.current) return;
          const t = audioRef.current.currentTime;
          if (
            abLoop.active &&
            abLoop.a !== null &&
            abLoop.b !== null &&
            t >= abLoop.b
          ) {
            audioRef.current.currentTime = abLoop.a;
            setCurrentTime(abLoop.a);
            return;
          }
          setCurrentTime(t);
        }}
        onEnded={() => setIsPlaying(false)}
      />

      {/* UPPER WORKSPACE (Left Rail + Active Screen) */}
      <div className="relative z-10 flex-1 min-h-0 flex gap-3 px-3.5 pt-3 pb-2">
        {/* LEFT NAVIGATION RAIL (Matches Mockups 2 & 3) */}
        <aside
          className="glass-panel w-[54px] shrink-0 flex flex-col items-center justify-between py-3.5 px-1.5"
          aria-label="Điều hướng chính XingListen"
        >
          {/* Glowing Cosmic Planet Orb */}
          <button
            type="button"
            onClick={() => setActiveView('library')}
            title="XingListen (星听) — Màn hình chính / Khám phá"
            className="w-9 h-9 rounded-full relative flex items-center justify-center transition-transform hover:scale-105"
            style={{
              background:
                'radial-gradient(circle at 32% 28%, #fde047 0%, #f472b6 38%, #9333ea 72%, #1e1b4b 100%)',
              boxShadow:
                '0 0 18px rgba(244, 114, 182, 0.65), inset 0 2px 4px rgba(255,255,255,0.6)'
            }}
          >
            <span className="w-7 h-2.5 rounded-full border border-white/40 -rotate-12 absolute" />
          </button>

          {/* Vertical Navigation Tabs */}
          <nav className="flex flex-col items-center gap-4 my-auto">
            <button
              type="button"
              onClick={() => setActiveView('library')}
              className={`group flex flex-col items-center gap-1.5 py-2.5 px-1.5 rounded-xl transition-all ${
                activeView === 'library'
                  ? 'bg-gradient-to-b from-purple-500/30 to-cyan-400/20 text-white border border-purple-400/40 shadow-[0_0_14px_rgba(192,132,252,0.3)]'
                  : 'text-[#9d93be] hover:text-white hover:bg-white/5'
              }`}
              title="Màn hình chính / Khám phá & Lịch sử"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span className="vertical-rail-label text-[11px] font-medium tracking-wide">
                Lịch sử
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('studio')}
              className={`group flex flex-col items-center gap-1.5 py-2.5 px-1.5 rounded-xl transition-all ${
                activeView === 'studio'
                  ? 'bg-gradient-to-b from-purple-500/30 to-cyan-400/20 text-white border border-purple-400/40 shadow-[0_0_14px_rgba(192,132,252,0.3)]'
                  : 'text-[#9d93be] hover:text-white hover:bg-white/5'
              }`}
              title="Không gian Luyện Nghe Chuyên Sâu (Bài học nhanh)"
            >
              <Pencil className="w-4 h-4 shrink-0" />
              <span className="vertical-rail-label text-[11px] font-medium tracking-wide">
                Bài học nhanh
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('vocab')}
              className={`group flex flex-col items-center gap-1.5 py-2.5 px-1.5 rounded-xl transition-all ${
                activeView === 'vocab'
                  ? 'bg-gradient-to-b from-purple-500/30 to-cyan-400/20 text-white border border-purple-400/40 shadow-[0_0_14px_rgba(192,132,252,0.3)]'
                  : 'text-[#9d93be] hover:text-white hover:bg-white/5'
              }`}
              title="Kho Từ Vựng & Thẻ Nhớ Flashcard SRS (Ghi chú nhanh)"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span className="vertical-rail-label text-[11px] font-medium tracking-wide">
                Ghi chú nhanh
              </span>
            </button>
          </nav>

          {/* Bottom Utility Icons (? and Settings/VoiceBoost) */}
          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsHotkeysOpen(true)}
              title="Bảng phím tắt luyện nghe rảnh tay"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#b8add9] hover:text-cyan-300 hover:bg-white/10 transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !voiceBoost;
                setVoiceBoost(next);
                if (boostFilterRef.current) {
                  boostFilterRef.current.gain.value = next ? 7 : 0;
                }
                showToast(
                  next
                    ? 'Đã bật Voice Boost (Lọc & làm rõ giọng tiếng Trung)'
                    : 'Đã tắt Voice Boost'
                );
              }}
              title="Cài đặt âm thanh & Lọc giọng nói (Voice Boost)"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                voiceBoost
                  ? 'text-cyan-300 bg-cyan-400/20 border border-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.4)]'
                  : 'text-[#b8add9] hover:text-white hover:bg-white/10'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* MAIN VIEWPORT COLUMN */}
        <div className="flex-1 min-w-0 flex flex-col gap-2.5">
          {/* TOP BAR: Conditional between Screen 1/3 Title Header and Screen 2 Full Marks Timeline Bar */}
          {activeView !== 'studio' ? (
            <div className="flex items-center gap-3 h-[52px] shrink-0">
              {/* Screen Title & Search Bar Box */}
              <div className="glass-panel flex-1 h-full flex items-center justify-between px-4 gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <h1 className="text-[17px] md:text-[19px] font-semibold tracking-tight text-white truncate">
                    {activeView === 'library'
                      ? 'Màn hình chính/Khám phá'
                      : 'Màn hình kho từ vựng và thẻ nhớ (Vocabulary & Spaced Repetition)'}
                  </h1>
                </div>

                {/* Quick Search Input */}
                <div className="flex items-center gap-2 bg-white/[0.06] border border-purple-300/20 rounded-full px-3 py-1.5 w-52 md:w-72 focus-within:border-cyan-400/60 transition-colors">
                  <Search className="w-3.5 h-3.5 text-purple-300/70 shrink-0" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm bài nghe, chữ Hán, Pinyin..."
                    className="bg-transparent border-none text-xs text-white placeholder-[#9d93be] w-full focus:outline-none"
                  />
                </div>
              </div>

              {/* Top-Right "có marks ⌄" Box matching Mockups 2 & 3 */}
              <button
                type="button"
                onClick={() => {
                  if (activeView === 'library') {
                    setOnlyWithMarks((prev) => !prev);
                    showToast(
                      !onlyWithMarks
                        ? 'Đang lọc các bài nghe có đánh dấu Marks'
                        : 'Hiển thị tất cả bài nghe'
                    );
                  } else {
                    setActiveView('studio');
                  }
                }}
                className={`glass-panel h-full px-4 min-w-[175px] flex items-center justify-between gap-3 text-sm font-medium transition-all ${
                  onlyWithMarks
                    ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                    : 'text-white/90 hover:border-purple-400/50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
                  <span>có marks</span>
                  <span className="text-xs font-mono-code text-amber-300/90">
                    ({currentLesson.marks.length})
                  </span>
                </div>
                <ChevronDown className="w-4 h-4 text-purple-200/70" />
              </button>
            </div>
          ) : (
            /* SCREEN 2 TOP TIMELINE BAR ("có marks 01:23 03:45 01:51" - Matches Mockup 1) */
            <div className="glass-panel h-[58px] shrink-0 px-5 flex items-center gap-5">
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-[16px] font-semibold tracking-tight text-white">
                  có marks
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBookmarkNoteInput('');
                    setIsBookmarkModalOpen(true);
                  }}
                  title="Đánh dấu mốc thời gian hiện tại (Ctrl+B)"
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-400/15 border border-amber-400/40 text-amber-200 hover:bg-amber-400/25 transition-colors whitespace-nowrap"
                >
                  + Ghim {formatTime(currentTime)}
                </button>
              </div>

              {/* Interactive Glowing Marks Timeline Track */}
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(
                    0,
                    Math.min(1, (e.clientX - rect.left) / rect.width)
                  );
                  seekTo(ratio * currentLesson.duration);
                }}
                className="relative flex-1 h-9 flex items-center cursor-pointer group"
                title="Nhấn vào thanh timeline hoặc các chấm sáng để nhảy tới mốc thời gian"
              >
                {/* Base Track Line */}
                <div className="w-full h-[3px] rounded-full bg-white/15 relative overflow-visible">
                  {/* Active Purple-Pink Gradient Progress Line */}
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-400 via-pink-400 to-amber-300 relative"
                    style={{
                      width: `${Math.min(
                        100,
                        (currentTime / Math.max(1, currentLesson.duration)) * 100
                      )}%`
                    }}
                  >
                    <span className="w-3 h-3 rounded-full bg-pink-200 shadow-[0_0_12px_#f472b6] absolute -right-1.5 -top-[4.5px]" />
                  </div>
                </div>

                {/* Main Interactive Timestamp Marks */}
                {currentLesson.marks.map((mark) => {
                  const pct = Math.min(
                    94,
                    Math.max(
                      6,
                      (mark.time / Math.max(1, currentLesson.duration)) * 100
                    )
                  );
                  const isCyan = mark.color === 'cyan';
                  const isDanger = mark.color === 'danger';
                  return (
                    <button
                      key={mark.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        seekTo(mark.time);
                        togglePlayPause(true);
                        showToast(`Tua tới mốc ${formatTime(mark.time)}: ${mark.note}`);
                      }}
                      style={{ left: `${pct}%` }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group/pin focus:outline-none"
                      title={`${formatTime(mark.time)} — ${mark.note}`}
                    >
                      <span
                        className={`text-[12px] font-mono-code font-medium -mt-6 mb-1.5 tracking-tight transition-transform group-hover/pin:scale-110 ${
                          isCyan
                            ? 'text-cyan-300'
                            : isDanger
                            ? 'text-rose-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {formatTime(mark.time)}
                      </span>
                      <span
                        className={`w-3 h-3 rounded-full transition-transform group-hover/pin:scale-125 ${
                          isCyan
                            ? 'bg-cyan-300 shadow-[0_0_12px_#22d3ee]'
                            : isDanger
                            ? 'bg-rose-400 shadow-[0_0_12px_#fb7185]'
                            : 'bg-amber-300 shadow-[0_0_12px_#fbbf24]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Mode Switcher Tabs inside Studio Top Bar */}
              <div className="flex items-center gap-1 bg-white/[0.05] p-1 rounded-full border border-purple-300/20 shrink-0">
                <button
                  type="button"
                  onClick={() => setStudioMode('transcript')}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-all whitespace-nowrap ${
                    studioMode === 'transcript'
                      ? 'bg-gradient-to-r from-purple-500/40 to-cyan-400/30 text-white border border-purple-300/40'
                      : 'text-purple-200/70 hover:text-white'
                  }`}
                >
                  Phụ đề & Vẽ
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('dictation')}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-all whitespace-nowrap ${
                    studioMode === 'dictation'
                      ? 'bg-gradient-to-r from-purple-500/40 to-cyan-400/30 text-white border border-purple-300/40'
                      : 'text-purple-200/70 hover:text-white'
                  }`}
                >
                  Chép chính tả
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('shadowing')}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-all whitespace-nowrap ${
                    studioMode === 'shadowing'
                      ? 'bg-gradient-to-r from-purple-500/40 to-cyan-400/30 text-white border border-purple-300/40'
                      : 'text-purple-200/70 hover:text-white'
                  }`}
                >
                  Shadowing
                </button>
              </div>
            </div>
          )}

          {/* =================================================================
              SCREEN 1: MÀN HÌNH CHÍNH / KHÁM PHÁ (3-Pane Layout — Ảnh 2)
             ================================================================= */}
          {activeView === 'library' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[240px_1fr_260px] gap-3">
              {/* LEFT PANE: + Thêm tệp & Folder Tree */}
              <aside className="glass-panel p-3.5 flex flex-col min-h-0">
                {/* Upload / Multi-Asset Creation Card */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    handleFilesAdded(e.dataTransfer.files, false);
                  }}
                  className={`rounded-xl p-3 text-center border transition-all mb-4 space-y-1.5 ${
                    isDraggingFile
                      ? 'border-cyan-400 bg-cyan-400/20 shadow-[0_0_20px_rgba(34,211,238,0.3)]'
                      : 'border-purple-400/40 bg-gradient-to-b from-purple-500/20 to-purple-900/20 hover:border-purple-300/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={openCreateLessonModal}
                    className="w-full py-1.5 px-3 rounded-lg font-semibold text-xs bg-gradient-to-r from-purple-500/45 to-cyan-400/35 border border-cyan-400/45 text-white hover:brightness-110 flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4 text-cyan-200" />
                    <span>Thêm bài (MP3, PDF, Ảnh, Chữ)</span>
                  </button>
                  <p className="text-[11px] text-purple-200/75 leading-snug">
                    Hoặc{' '}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="underline text-cyan-300 hover:text-cyan-200 font-medium"
                    >
                      chọn nhanh nhiều tệp
                    </button>{' '}
                    từ máy
                  </p>
                </div>

                {/* Folder Hierarchy Tree matching Mockup 2 */}
                <div className="flex-1 overflow-y-auto custom-scroll pr-1 space-y-1 text-[13px]">
                  <button
                    type="button"
                    onClick={() => setSelectedFolder('all')}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      selectedFolder === 'all'
                        ? 'bg-purple-500/25 text-white font-medium'
                        : 'text-purple-100/80 hover:bg-white/5'
                    }`}
                  >
                    <Folder className="w-4 h-4 text-purple-300 shrink-0" />
                    <span>Thư mục của tôi</span>
                  </button>

                  {/* Nested Branch: Giáo trình HSK 3 */}
                  <div className="tree-branch space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedFolder('all')}
                      className="tree-node-line w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-white font-medium hover:bg-white/5"
                    >
                      <FolderOpen className="w-4 h-4 text-purple-400 fill-purple-400/30 shrink-0" />
                      <span>Giáo trình HSK 3</span>
                    </button>

                    <div className="tree-branch space-y-1">
                      {[
                        { id: 'hsk3-1-5', label: 'Bài 1 - 5' },
                        { id: 'hsk3-1-6', label: 'Bài 1 - 6' },
                        { id: 'hsk3-audio', label: 'File nghe bài khóa' }
                      ].map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setSelectedFolder(sub.id)}
                          className={`tree-node-line w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                            selectedFolder === sub.id
                              ? 'bg-purple-500/30 text-cyan-300 font-medium'
                              : 'text-purple-200/75 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <Folder className="w-3.5 h-3.5 text-purple-300/70 shrink-0" />
                          <span className="truncate">{sub.label}</span>
                        </button>
                      ))}
                    </div>

                    {[
                      { id: 'audio-text', label: 'File nghe bài khóa' },
                      { id: 'lesson-2-4', label: 'Bài 2 - 4' },
                      { id: 'lesson-3-5', label: 'Bài 3 - 5' },
                      { id: 'hsk3-1-5', label: 'Đặt nghe lại' }
                    ].map((node, idx) => (
                      <button
                        key={`${node.id}-${idx}`}
                        type="button"
                        onClick={() => setSelectedFolder(node.id)}
                        className={`tree-node-line w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                          selectedFolder === node.id
                            ? 'bg-purple-500/30 text-cyan-300 font-medium'
                            : 'text-purple-200/75 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <Folder className="w-3.5 h-3.5 text-purple-300/70 shrink-0" />
                        <span className="truncate">{node.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Smart Status Filters at Bottom of Left Pane */}
                  <div className="pt-3 mt-3 border-t border-purple-300/15 space-y-1">
                    {[
                      { id: 'done', label: 'Đã nghe' },
                      { id: 'unheard', label: 'Chưa nghe' },
                      { id: 'in-progress', label: 'Đang nghe dở' }
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          setSelectedStatus(
                            selectedStatus === st.id ? 'all' : st.id
                          )
                        }
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                          selectedStatus === st.id
                            ? 'bg-cyan-400/20 text-cyan-200 font-medium'
                            : 'text-purple-200/75 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            selectedStatus === st.id
                              ? 'bg-cyan-300 shadow-[0_0_8px_#22d3ee]'
                              : 'bg-purple-300/50'
                          }`}
                        />
                        <span>{st.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </aside>

              {/* CENTER PANE: Vừa nghe gần đây & Thư viện bài nghe */}
              <section className="glass-panel p-4 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto custom-scroll pr-1.5">
                  {/* Section 1: Vừa nghe gần đây */}
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="editorial-heading text-[22px] text-white">
                      Vừa nghe gần đây
                    </h2>
                    <div className="flex items-center gap-2">
                      {(selectedFolder !== 'all' ||
                        selectedStatus !== 'all' ||
                        onlyWithMarks ||
                        searchQuery) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFolder('all');
                            setSelectedStatus('all');
                            setOnlyWithMarks(false);
                            setSearchQuery('');
                          }}
                          className="text-xs text-cyan-300 hover:underline"
                        >
                          Xóa bộ lọc
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openCreateLessonModal}
                        className="px-3 py-1 rounded-full text-xs font-medium bg-white/10 hover:bg-white/15 border border-purple-300/30 text-purple-100 transition-all"
                      >
                        + Tạo bài học mới
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('studio')}
                        className="px-3 py-1 rounded-full text-xs font-medium bg-gradient-to-r from-purple-500/35 to-cyan-400/25 border border-cyan-400/40 text-white hover:brightness-110 transition-all"
                      >
                        Mở không gian học →
                      </button>
                    </div>
                  </div>

                  {filteredLessons.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-purple-300/30 bg-white/[0.03] p-8 text-center my-4 space-y-3">
                      <FileAudio className="w-10 h-10 text-purple-300/60 mx-auto" />
                      <div className="space-y-1">
                        <h3 className="text-base font-semibold text-white">
                          Chưa có bài nghe nào trong thư viện
                        </h3>
                        <p className="text-xs text-purple-200/70 max-w-md mx-auto leading-relaxed">
                          Bạn có thể thêm cùng lúc tệp âm thanh MP3, đề PDF, hình ảnh và văn bản tiếng Trung. Thêm xong vẫn có thể chỉnh sửa, xóa hoặc thêm bớt bất cứ lúc nào.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={openCreateLessonModal}
                          className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-500/45 to-cyan-400/35 border border-cyan-400/50 text-white hover:brightness-110 flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Tạo bài học (MP3 + PDF + Ảnh + Văn bản)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-2 rounded-xl text-xs font-medium bg-white/10 hover:bg-white/15 border border-purple-300/25 text-purple-100 flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Chọn nhanh nhiều tệp từ máy</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
                        {(recentLessons.length > 0
                          ? recentLessons
                          : filteredLessons.slice(0, 4)
                        ).map((lesson) => {
                          const isSelected = lesson.id === currentLesson.id;
                          const pdfCount = (lesson.assets || []).filter(
                            (a) => a.type === 'pdf'
                          ).length;
                          const imgCount = (lesson.assets || []).filter(
                            (a) => a.type === 'image'
                          ).length;
                          return (
                            <div
                              key={lesson.id}
                              onClick={() =>
                                handleSelectLesson(lesson.id, true)
                              }
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter')
                                  handleSelectLesson(lesson.id, true);
                              }}
                              className={`group rounded-2xl p-3.5 transition-all cursor-pointer border text-left flex flex-col justify-between gap-2.5 ${
                                isSelected
                                  ? 'bg-[#261e4b]/85 border-purple-300/55 shadow-[0_0_22px_rgba(192,132,252,0.22)]'
                                  : 'bg-[#1a1536]/65 border-purple-300/20 hover:bg-[#231c47]/75 hover:border-purple-300/40'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectLesson(lesson.id, true);
                                  }}
                                  title="Nhấn để mở bài học này ngay"
                                  className="w-11 h-12 rounded-xl bg-white/[0.06] hover:bg-cyan-400/20 border border-purple-300/25 hover:border-cyan-400/60 flex flex-col items-center justify-center shrink-0 text-purple-200/90 hover:text-cyan-300 transition-colors"
                                >
                                  <Music className="w-4 h-4 mb-0.5" />
                                  <span className="text-[9px] font-mono-code font-semibold tracking-wider">
                                    {lesson.source}
                                  </span>
                                </button>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-[14px] font-semibold text-white truncate">
                                      {lesson.title}
                                    </h3>

                                    {/* Always-visible action buttons: Mở học | Sửa | Xóa */}
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleSelectLesson(lesson.id, true);
                                        }}
                                        className="px-2 py-1 rounded-lg bg-cyan-400/20 hover:bg-cyan-400/35 border border-cyan-400/40 text-cyan-200 text-[11px] font-medium transition-colors"
                                      >
                                        Mở học
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openEditLessonModal(lesson);
                                        }}
                                        title="Sửa / Thêm bớt MP3, PDF, Ảnh, Văn bản"
                                        className="px-2 py-1 rounded-lg bg-purple-500/25 hover:bg-purple-500/40 border border-purple-300/35 text-purple-100 text-[11px] font-medium transition-colors"
                                      >
                                        Sửa
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setLessons((prev) =>
                                            prev.filter((x) => x.id !== lesson.id)
                                          );
                                          showToast(
                                            `Đã xóa bài nghe "${lesson.title}"`
                                          );
                                        }}
                                        title="Xóa bài nghe này"
                                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Asset Summary Badges */}
                                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                    {lesson.audioUrl && (
                                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
                                        Có MP3
                                      </span>
                                    )}
                                    {pdfCount > 0 && (
                                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/25 text-amber-200 border border-amber-400/35">
                                        {pdfCount} PDF
                                      </span>
                                    )}
                                    {imgCount > 0 && (
                                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/25 text-amber-200 border border-amber-400/35">
                                        {imgCount} Ảnh
                                      </span>
                                    )}
                                    {lesson.sentences.length > 0 && (
                                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-purple-500/25 text-purple-200 border border-purple-400/35">
                                        {lesson.sentences.length} câu chữ
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 text-[11px] text-purple-200/70 pt-0.5">
                                <span className="shrink-0">Đã nghe</span>
                                <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-purple-400 to-pink-400"
                                    style={{ width: `${lesson.progress}%` }}
                                  />
                                </div>
                                <span className="shrink-0 text-purple-200/60">
                                  {lesson.dateAdded}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Section 2: Thư viện bài nghe */}
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="editorial-heading text-[22px] text-white">
                          Thư viện bài nghe
                        </h2>
                        <span className="text-xs text-purple-200/70">
                          Nhấp vào bài bất kỳ để mở học ngay, hoặc nhấn "Sửa" để thêm bớt MP3/PDF/Ảnh/Văn bản
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {libraryLessons.map((lesson) => {
                          const isSelected = lesson.id === currentLesson.id;
                          const pdfCount = (lesson.assets || []).filter(
                            (a) => a.type === 'pdf'
                          ).length;
                          const imgCount = (lesson.assets || []).filter(
                            (a) => a.type === 'image'
                          ).length;
                          return (
                            <div
                              key={`lib-${lesson.id}`}
                              onClick={() =>
                                handleSelectLesson(lesson.id, true)
                              }
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter')
                                  handleSelectLesson(lesson.id, true);
                              }}
                              className={`group rounded-2xl p-3.5 transition-all cursor-pointer border text-left flex flex-col justify-between gap-2.5 ${
                                isSelected
                                  ? 'bg-[#261e4b]/85 border-cyan-400/55 shadow-[0_0_20px_rgba(34,211,238,0.2)]'
                                  : 'bg-[#1a1536]/65 border-purple-300/20 hover:bg-[#231c47]/75 hover:border-purple-300/40'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectLesson(lesson.id, true);
                                  }}
                                  title="Nhấn để mở bài học này ngay"
                                  className="w-11 h-12 rounded-xl bg-white/[0.06] hover:bg-cyan-400/20 border border-purple-300/25 hover:border-cyan-400/60 flex flex-col items-center justify-center shrink-0 text-purple-200/90 hover:text-cyan-300 transition-colors"
                                >
                                  <Music className="w-4 h-4 mb-0.5" />
                                  <span className="text-[9px] font-mono-code font-semibold">
                                    {lesson.source}
                                  </span>
                                </button>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <h3 className="text-[14px] font-semibold text-white truncate">
                                      {lesson.title}
                                    </h3>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleSelectLesson(lesson.id, true);
                                        }}
                                        className="px-2 py-1 rounded-lg bg-cyan-400/20 hover:bg-cyan-400/35 border border-cyan-400/40 text-cyan-200 text-[11px] font-medium transition-colors"
                                      >
                                        Mở học
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openEditLessonModal(lesson);
                                        }}
                                        title="Sửa / Thêm bớt MP3, PDF, Ảnh, Văn bản"
                                        className="px-2 py-1 rounded-lg bg-purple-500/25 hover:bg-purple-500/40 border border-purple-300/35 text-purple-100 text-[11px] font-medium transition-colors"
                                      >
                                        Sửa
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setLessons((prev) =>
                                            prev.filter(
                                              (x) => x.id !== lesson.id
                                            )
                                          );
                                          showToast(
                                            `Đã xóa bài nghe "${lesson.title}"`
                                          );
                                        }}
                                        title="Xóa bài nghe này"
                                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                    {lesson.audioUrl && (
                                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
                                        Có MP3
                                      </span>
                                    )}
                                    {pdfCount > 0 && (
                                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/25 text-amber-200 border border-amber-400/35">
                                        {pdfCount} PDF
                                      </span>
                                    )}
                                    {imgCount > 0 && (
                                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/25 text-amber-200 border border-amber-400/35">
                                        {imgCount} Ảnh
                                      </span>
                                    )}
                                    {lesson.sentences.length > 0 && (
                                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-purple-500/25 text-purple-200 border border-purple-400/35">
                                        {lesson.sentences.length} câu chữ
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 text-[11px] text-purple-200/70 pt-0.5">
                                <span className="shrink-0">Đã nghe</span>
                                <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-purple-400 to-cyan-400"
                                    style={{ width: `${lesson.progress}%` }}
                                  />
                                </div>
                                <span className="shrink-0 text-purple-200/60">
                                  {lesson.dateAdded}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </section>

              {/* RIGHT PANE: Bookmark & Quick Jump (Matches Mockup 2) */}
              <aside className="glass-panel p-4 flex flex-col min-h-0">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[16px] font-semibold text-white">
                    Bookmark
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setBookmarkNoteInput('');
                      setIsBookmarkModalOpen(true);
                    }}
                    title="Thêm Bookmark mới"
                    className="text-purple-200/70 hover:text-white p-1"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scroll space-y-3 pr-1">
                  {currentLesson.marks.length === 0 ? (
                    <p className="text-xs text-purple-200/60 leading-relaxed">
                      Bài nghe này chưa có mốc đánh dấu. Nhấn{' '}
                      <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono-code">
                        Ctrl+B
                      </kbd>{' '}
                      khi đang nghe để lưu mốc thời gian!
                    </p>
                  ) : (
                    currentLesson.marks.map((mark, idx) => (
                      <button
                        key={mark.id}
                        type="button"
                        onClick={() => {
                          setActiveView('studio');
                          seekTo(mark.time);
                          togglePlayPause(true);
                        }}
                        className="w-full text-left p-2.5 rounded-xl hover:bg-white/[0.06] border border-transparent hover:border-purple-300/30 transition-all group relative pl-6"
                      >
                        {/* Vertical guide line & icon matching Mockup 2 */}
                        <span className="absolute left-2 top-3.5 bottom-2 w-[1px] bg-purple-300/20" />
                        {idx === 0 ? (
                          <Bookmark className="w-3.5 h-3.5 text-purple-400 fill-purple-400 absolute left-0.5 top-3" />
                        ) : (
                          <span
                            className={`w-2.5 h-2.5 rounded-full absolute left-1 top-3.5 ${
                              mark.color === 'cyan'
                                ? 'bg-cyan-300 shadow-[0_0_8px_#22d3ee]'
                                : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                            }`}
                          />
                        )}
                        <div className="font-mono-code text-[13px] font-semibold text-amber-300 mb-1 group-hover:text-cyan-300 transition-colors">
                          {formatTime(mark.time)}
                        </div>
                        <p className="text-[12.5px] text-purple-100/80 leading-relaxed line-clamp-3">
                          {mark.note}
                        </p>
                      </button>
                    ))
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveView('studio')}
                  className="mt-3 w-full py-2 rounded-xl bg-gradient-to-r from-purple-500/35 to-cyan-500/30 border border-purple-300/35 text-xs font-semibold text-white hover:brightness-110 transition-all"
                >
                  Vào Không gian Luyện Nghe →
                </button>
              </aside>
            </div>
          )}

          {/* =================================================================
              SCREEN 2: KHÔNG GIAN LUYỆN NGHE CHUYÊN SÂU (Split-Screen — Ảnh 1)
             ================================================================= */}
          {activeView === 'studio' && (
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              {/* CENTER SPLIT-SCREEN (Left: pdf, đề, ảnh | Right: note (có định dạng), ảnh, pdf) */}
              <div
                className={`flex-1 min-h-0 grid grid-cols-1 gap-2.5 ${
                  docPanelSize === 'full'
                    ? 'lg:grid-cols-1'
                    : docPanelSize === 'wide'
                    ? 'lg:grid-cols-[1.45fr_1fr]'
                    : 'lg:grid-cols-2'
                }`}
              >
                {/* LEFT SPLIT PANEL: Interactive PDF/Images/Transcript, Canvas Drawing, Dictation & Shadowing */}
                <section
                  onDragOver={(e) => {
                    e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFilesAdded(e.dataTransfer.files, true);
                  }}
                  className="glass-panel px-2.5 py-2 flex flex-col min-h-0 relative overflow-hidden"
                >
                  {/* Compact Single-Row Top Toolbar */}
                  <div className="flex items-center justify-between gap-1.5 mb-1.5 z-10 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h2 className="text-[15px] font-semibold text-white tracking-tight mr-0.5">
                        pdf, đề, ảnh
                      </h2>

                      <button
                        type="button"
                        onClick={() => studioQuickAssetInputRef.current?.click()}
                        title="Tải thêm file PDF, ảnh chụp đề bài hoặc file văn bản vào khung này"
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 flex items-center gap-1 transition-colors"
                      >
                        <Upload className="w-3 h-3" />
                        <span>+ Tài liệu (PDF/Ảnh)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsAddingSentenceInline(true)}
                        title="Nhập hoặc dán thêm văn bản tiếng Trung vào khung tài liệu"
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-400/45 text-cyan-200 flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Thêm văn bản</span>
                      </button>

                      {studioMode === 'transcript' &&
                        currentLesson.sentences.length > 0 && (
                          <div className="flex items-center gap-0.5 bg-white/[0.04] p-0.5 rounded-md border border-purple-300/20">
                            {[
                              { key: 'hanzi', label: 'Hán' },
                              { key: 'pinyin', label: 'Pinyin' },
                              { key: 'meaning', label: 'Nghĩa' },
                              { key: 'blur', label: 'Làm mờ' }
                            ].map((item) => {
                              const active =
                                layers[item.key as keyof typeof layers];
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  onClick={() =>
                                    setLayers((prev) => ({
                                      ...prev,
                                      [item.key]:
                                        !prev[item.key as keyof typeof layers]
                                    }))
                                  }
                                  className={`px-1.5 py-0.5 rounded text-[10.5px] font-medium transition-colors ${
                                    active
                                      ? 'bg-purple-500/35 text-amber-200 border border-purple-300/40'
                                      : 'text-purple-200/60 hover:text-white'
                                  }`}
                                >
                                  {item.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                    </div>

                    {/* Panel Width Switcher + 4 Drawing Tool Icons */}
                    <div className="flex items-center gap-1.5">
                      <div className="flex items-center bg-white/[0.04] border border-purple-300/25 rounded-md p-0.5 gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDocPanelSize((prev) =>
                              prev === 'normal'
                                ? 'wide'
                                : prev === 'wide'
                                ? 'full'
                                : 'normal'
                            )
                          }
                          title="Đổi độ rộng khung tài liệu (50% / 60% / 100% Toàn khung)"
                          className="px-1.5 py-0.5 rounded text-[10.5px] font-medium text-cyan-200 hover:bg-white/10 flex items-center gap-1 transition-colors"
                        >
                          {docPanelSize === 'full' ? (
                            <>
                              <Minimize2 className="w-3 h-3 text-cyan-300" />
                              <span>Chia đôi</span>
                            </>
                          ) : (
                            <>
                              <Maximize2 className="w-3 h-3 text-cyan-300" />
                              <span>
                                {docPanelSize === 'wide'
                                  ? 'Toàn khung'
                                  : 'Mở rộng'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center bg-white/[0.04] border border-purple-300/25 rounded-md p-0.5 gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            const next = drawTool === 'pen' ? 'none' : 'pen';
                            setDrawTool(next);
                            showToast(
                              next === 'pen'
                                ? 'Đã bật Bút vẽ vàng phát sáng — Vẽ trực tiếp lên tài liệu!'
                                : 'Đã tắt bút vẽ'
                            );
                          }}
                          title="Bút vẽ tay phát sáng"
                          className={`p-1 rounded transition-colors ${
                            drawTool === 'pen'
                              ? 'bg-amber-400/25 text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.4)]'
                              : 'text-amber-300/80 hover:bg-white/10'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const next =
                              drawTool === 'highlighter'
                                ? 'none'
                                : 'highlighter';
                            setDrawTool(next);
                            showToast(
                              next === 'highlighter'
                                ? 'Đã bật Bút Highlight vàng trên tài liệu'
                                : 'Đã tắt bút Highlight'
                            );
                          }}
                          title="Bút tô sáng (Highlighter)"
                          className={`p-1 rounded transition-colors ${
                            drawTool === 'highlighter'
                              ? 'bg-amber-400/25 text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.4)]'
                              : 'text-purple-200/70 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <Highlighter className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const next =
                              drawTool === 'calligraphy'
                                ? 'none'
                                : 'calligraphy';
                            setDrawTool(next);
                            setShowHandwritingDemo(true);
                            showToast(
                              next === 'calligraphy'
                                ? 'Chế độ viết chữ tay phát sáng (như mẫu Ảnh 1)'
                                : 'Đã chuyển về chế độ chọn từ điển'
                            );
                          }}
                          title="Viết chữ tay phát sáng"
                          className={`p-1 rounded transition-colors ${
                            drawTool === 'calligraphy'
                              ? 'bg-amber-400/25 text-amber-300'
                              : 'text-purple-200/70 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>

                        <div className="w-[1px] h-3.5 bg-purple-300/20 mx-0.5" />

                        <button
                          type="button"
                          onClick={clearDrawCanvas}
                          title="Xóa toàn bộ nét vẽ tay"
                          className="p-1 rounded text-purple-200/70 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* MAIN STAGE AREA */}
                  <div
                    className={`relative flex-1 min-h-0 overflow-y-auto custom-scroll pr-1 ${
                      layers.blur ? 'blur-mode' : ''
                    }`}
                  >
                    {/* MODE 1: Interactive PDF + Images + Multi-Layer Chinese Transcript + Glowing Gold Highlights */}
                    {studioMode === 'transcript' && (
                      <div className="space-y-3 pb-3 h-full flex flex-col">
                        {/* ATTACHED PDF DOCUMENTS & IMAGES DISPLAY — Edge-to-edge & Full Height */}
                        {currentLesson.assets &&
                          currentLesson.assets.length > 0 && (
                            <div className="space-y-2.5 flex-1 flex flex-col">
                              {currentLesson.assets.map((asset) => {
                                const pdfSrc = asset.url.includes('#')
                                  ? asset.url
                                  : `${asset.url}#view=FitH&navpanes=0`;
                                return (
                                  <div
                                    key={asset.id}
                                    className="rounded-xl bg-black/45 border border-purple-300/25 overflow-hidden flex-1 flex flex-col"
                                  >
                                    <div className="flex items-center justify-between gap-2 px-2.5 py-1 bg-[#120e24]/90 border-b border-purple-300/15">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {asset.type === 'pdf' ? (
                                          <FileText className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                        ) : (
                                          <ImageIcon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                        )}
                                        <span className="text-[11.5px] font-medium text-purple-100 truncate">
                                          {asset.name}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFullscreenAsset(asset)
                                          }
                                          title="Phóng to tài liệu toàn màn hình để đọc rõ hơn"
                                          className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 text-[11px] flex items-center gap-1"
                                        >
                                          <Maximize2 className="w-2.5 h-2.5" />
                                          <span>Phóng to</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveAssetFromCurrentLesson(
                                              asset.id
                                            )
                                          }
                                          title="Xóa tài liệu này"
                                          className="px-2 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 text-[11px] flex items-center gap-1"
                                        >
                                          <Trash2 className="w-2.5 h-2.5" />
                                          <span>Xóa</span>
                                        </button>
                                      </div>
                                    </div>

                                    {asset.type === 'pdf' ? (
                                      <iframe
                                        src={pdfSrc}
                                        title={asset.name}
                                        className={`w-full flex-1 bg-white border-0 ${
                                          docPanelSize === 'full'
                                            ? 'h-[calc(100vh-175px)] min-h-[600px]'
                                            : 'h-[calc(100vh-195px)] min-h-[520px]'
                                        }`}
                                      />
                                    ) : (
                                      <img
                                        src={asset.url}
                                        alt={asset.name}
                                        onClick={() =>
                                          setFullscreenAsset(asset)
                                        }
                                        title="Nhấn vào ảnh để phóng to toàn màn hình"
                                        className="w-full max-h-[calc(100vh-195px)] object-contain bg-black/60 cursor-zoom-in"
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                        {/* EMPTY STATE WHEN NEITHER ASSETS NOR SENTENCES EXIST */}
                        {(!currentLesson.assets ||
                          currentLesson.assets.length === 0) &&
                        currentLesson.sentences.length === 0 &&
                        !isAddingSentenceInline ? (
                          <div className="rounded-2xl border border-dashed border-purple-300/30 bg-white/[0.03] p-6 text-center space-y-3">
                            <p className="text-sm font-medium text-white">
                              Chưa có tài liệu (PDF, đề, ảnh hoặc văn bản)
                            </p>
                            <p className="text-xs text-purple-200/70 max-w-md mx-auto leading-relaxed">
                              Hãy tải lên tệp PDF, hình ảnh đề bài hoặc nhập văn bản tiếng Trung vào khung tài liệu này. Thêm xong bạn vẫn có thể sửa, xóa hoặc thêm bớt tùy ý.
                            </p>
                            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  studioQuickAssetInputRef.current?.click()
                                }
                                className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-500/45 to-cyan-400/35 border border-cyan-400/50 text-white hover:brightness-110 flex items-center gap-1.5"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>+ Tải tài liệu (PDF / Đề / Ảnh / File chữ)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsAddingSentenceInline(true)}
                                className="px-4 py-2 rounded-xl text-xs font-medium bg-white/10 hover:bg-white/15 border border-purple-300/25 text-purple-100"
                              >
                                + Nhập văn bản
                              </button>
                            </div>
                          </div>
                        ) : (
                          /* TRANSCRIPT SENTENCES WITH INLINE EDIT & DELETE */
                          <div className="space-y-4">
                            {currentLesson.sentences.map((sent) => {
                              const isActive =
                                currentTime >= sent.start &&
                                currentTime < sent.end;
                              const isEditingThis =
                                editingSentenceId === sent.id;

                              if (isEditingThis) {
                                return (
                                  <div
                                    key={sent.id}
                                    className="rounded-xl p-3 bg-purple-900/40 border border-cyan-400/50 space-y-2.5"
                                  >
                                    <div>
                                      <label className="block text-[11px] text-purple-200/80 mb-1">
                                        Chữ Hán:
                                      </label>
                                      <input
                                        type="text"
                                        value={editSentHanzi}
                                        onChange={(e) =>
                                          setEditSentHanzi(e.target.value)
                                        }
                                        className="w-full rounded-lg bg-black/50 border border-purple-300/30 px-3 py-1.5 font-cn text-base text-white focus:outline-none focus:border-cyan-400"
                                      />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <div>
                                        <label className="block text-[11px] text-purple-200/80 mb-1">
                                          Pinyin (để trống sẽ tự tạo):
                                        </label>
                                        <input
                                          type="text"
                                          value={editSentPinyin}
                                          onChange={(e) =>
                                            setEditSentPinyin(e.target.value)
                                          }
                                          className="w-full rounded-lg bg-black/50 border border-purple-300/30 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[11px] text-purple-200/80 mb-1">
                                          Nghĩa tiếng Việt:
                                        </label>
                                        <input
                                          type="text"
                                          value={editSentMeaning}
                                          onChange={(e) =>
                                            setEditSentMeaning(e.target.value)
                                          }
                                          className="w-full rounded-lg bg-black/50 border border-purple-300/30 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                                        />
                                      </div>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingSentenceId(null)
                                        }
                                        className="px-3 py-1 rounded-lg text-xs bg-white/10 text-purple-200"
                                      >
                                        Hủy
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSaveEditedSentenceInline(
                                            sent.id
                                          )
                                        }
                                        className="px-3 py-1 rounded-lg text-xs font-semibold bg-cyan-500/30 border border-cyan-400/50 text-cyan-100"
                                      >
                                        Lưu câu
                                      </button>
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={sent.id}
                                  className={`sentence-card group rounded-xl p-2.5 -mx-2.5 transition-all ${
                                    isActive
                                      ? 'bg-purple-500/15 border border-purple-300/35'
                                      : 'hover:bg-white/[0.03]'
                                  }`}
                                >
                                  {layers.hanzi && (
                                    <div className="hanzi-line font-cn text-[24px] md:text-[26px] font-medium leading-[1.55] tracking-wide text-white flex flex-wrap items-baseline gap-y-1">
                                      {sent.tokens.map((token, tIdx) => (
                                        <span
                                          key={tIdx}
                                          onClick={(e) =>
                                            handleWordClick(token, e)
                                          }
                                          className="cursor-pointer rounded px-0.5 transition-all hover:bg-amber-400/25 hover:text-amber-200"
                                          title="Nhấn để tra từ điển & phát âm"
                                        >
                                          {token}
                                        </span>
                                      ))}

                                      <div className="ml-auto flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            seekTo(sent.start);
                                            speakChinese(
                                              sent.tokens.join(''),
                                              playbackRate
                                            );
                                          }}
                                          title="Phát câu này"
                                          className="text-xs font-mono-code text-purple-300/70 hover:text-cyan-300 px-1.5 py-0.5 rounded bg-white/5"
                                        >
                                          ▶ {formatTime(sent.start)}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingSentenceId(sent.id);
                                            setEditSentHanzi(
                                              sent.tokens.join('')
                                            );
                                            setEditSentPinyin(sent.pinyin);
                                            setEditSentMeaning(sent.meaning);
                                          }}
                                          title="Sửa câu này"
                                          className="p-1 rounded bg-white/5 hover:bg-purple-500/30 text-purple-200/70 hover:text-white"
                                        >
                                          <Pencil className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDeleteSentenceFromCurrentLesson(
                                              sent.id
                                            )
                                          }
                                          title="Xóa câu này"
                                          className="p-1 rounded bg-white/5 hover:bg-rose-500/30 text-purple-200/70 hover:text-rose-300"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {layers.pinyin && sent.pinyin && (
                                    <p className="pinyin-line text-[15px] text-purple-200/80 mt-1 font-normal tracking-wide">
                                      {sent.pinyin}
                                    </p>
                                  )}

                                  {layers.meaning && sent.meaning && (
                                    <p className="text-[13.5px] text-purple-200/60 mt-1">
                                      {sent.meaning}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* INLINE ADD NEW SENTENCE / MULTI-LINE TEXT OR ATTACH PDF/IMAGE BAR */}
                        {isAddingSentenceInline ? (
                          <form
                            onSubmit={handleAddSentenceInline}
                            className="rounded-xl p-3.5 bg-purple-900/35 border border-cyan-400/45 space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-cyan-300">
                                Nhập hoặc dán văn bản tiếng Trung vào tài liệu
                              </span>
                              <button
                                type="button"
                                onClick={() => setIsAddingSentenceInline(false)}
                                className="text-purple-200/70 hover:text-white"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <textarea
                              rows={3}
                              required
                              value={newSentHanzi}
                              onChange={(e) => setNewSentHanzi(e.target.value)}
                              placeholder={
                                'Nhập 1 câu hoặc dán nhiều dòng văn bản tiếng Trung...\nVí dụ: 我们在听这首歌，多美的茶。'
                              }
                              className="w-full rounded-lg bg-black/50 border border-purple-300/30 px-3 py-2 font-cn text-sm text-white focus:outline-none focus:border-cyan-400"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={newSentPinyin}
                                onChange={(e) =>
                                  setNewSentPinyin(e.target.value)
                                }
                                placeholder="Pinyin (tùy chọn - để trống sẽ tự tạo)"
                                className="w-full rounded-lg bg-black/50 border border-purple-300/30 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                              />
                              <input
                                type="text"
                                value={newSentMeaning}
                                onChange={(e) =>
                                  setNewSentMeaning(e.target.value)
                                }
                                placeholder="Nghĩa tiếng Việt (tùy chọn)"
                                className="w-full rounded-lg bg-black/50 border border-purple-300/30 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setIsAddingSentenceInline(false)}
                                className="px-3 py-1 rounded-lg text-xs bg-white/10 text-purple-200"
                              >
                                Hủy
                              </button>
                              <button
                                type="submit"
                                className="px-3.5 py-1 rounded-lg text-xs font-semibold bg-gradient-to-r from-purple-500 to-cyan-500 text-white"
                              >
                                + Lưu văn bản
                              </button>
                            </div>
                          </form>
                        ) : (
                          ((currentLesson.assets &&
                            currentLesson.assets.length > 0) ||
                            currentLesson.sentences.length > 0) && (
                            <div className="flex flex-wrap items-center gap-2 pt-2">
                              <button
                                type="button"
                                onClick={() =>
                                  studioQuickAssetInputRef.current?.click()
                                }
                                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] border border-purple-300/25 text-purple-100 flex items-center gap-1.5"
                              >
                                <Upload className="w-3.5 h-3.5 text-amber-300" />
                                <span>+ Thêm tài liệu (PDF / Ảnh)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsAddingSentenceInline(true)}
                                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] border border-purple-300/25 text-purple-100 flex items-center gap-1.5"
                              >
                                <Plus className="w-3.5 h-3.5 text-cyan-300" />
                                <span>+ Thêm văn bản</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openEditLessonModal(currentLesson)
                                }
                                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] border border-purple-300/25 text-purple-100 flex items-center gap-1.5"
                              >
                                <Pencil className="w-3.5 h-3.5 text-purple-300" />
                                <span>Quản lý / Sửa tất cả tệp</span>
                              </button>
                            </div>
                          )
                        )}

                        {/* Glowing Cursive Gold Handwriting Annotation matching Mockup 1 */}
                        {showHandwritingDemo && (
                          <div className="pt-1 pl-4 select-none pointer-events-none">
                            <p
                              className="gold-handwriting-preview text-[24px] leading-snug -rotate-2"
                              style={{
                                fontFamily:
                                  "'Cormorant Garamond', 'Brush Script MT', cursive",
                                fontStyle: 'italic',
                                fontWeight: 600
                              }}
                            >
                              ghi lên bằng vẽ,
                              <br />
                              viết thành chữ
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* MODE 2: Dictation (Nghe chép chính tả từng câu) */}
                    {studioMode === 'dictation' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between bg-white/[0.04] p-3 rounded-xl border border-purple-300/20">
                          <span className="text-xs font-semibold text-cyan-300">
                            Câu {dictationIndex + 1} /{' '}
                            {currentLesson.sentences.length}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const sent =
                                  currentLesson.sentences[dictationIndex];
                                if (sent) {
                                  speakChinese(
                                    sent.tokens.join(''),
                                    playbackRate
                                  );
                                }
                              }}
                              className="px-3 py-1 rounded-full text-xs bg-purple-500/30 border border-purple-300/40 text-white hover:bg-purple-500/45"
                            >
                              🔊 Nghe lại câu này
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextIdx =
                                  (dictationIndex + 1) %
                                  currentLesson.sentences.length;
                                setDictationIndex(nextIdx);
                                setDictationInput('');
                                setDictationFeedback(null);
                                speakChinese(
                                  currentLesson.sentences[
                                    nextIdx
                                  ].tokens.join(''),
                                  playbackRate
                                );
                              }}
                              className="px-3 py-1 rounded-full text-xs bg-white/10 text-purple-100 hover:bg-white/15"
                            >
                              Câu tiếp →
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={3}
                          value={dictationInput}
                          onChange={(e) => setDictationInput(e.target.value)}
                          placeholder="Nghe và gõ lại câu tiếng Trung vừa nghe (ví dụ: 我们在听这首歌，多美的茶。)..."
                          className="w-full rounded-xl bg-[#0d0a1f]/80 border border-purple-300/30 p-3.5 font-cn text-lg text-white placeholder-purple-300/40 focus:outline-none focus:border-cyan-400"
                        />

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={handleCheckDictation}
                            className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-500/45 to-cyan-400/35 border border-cyan-400/50 text-white"
                          >
                            Chấm điểm chính tả
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const sent =
                                currentLesson.sentences[dictationIndex];
                              if (sent) {
                                setDictationInput(sent.tokens.join(''));
                                handleCheckDictation();
                              }
                            }}
                            className="px-4 py-2 rounded-xl text-xs font-medium bg-white/10 text-purple-200 hover:text-white"
                          >
                            Hiện đáp án mẫu
                          </button>
                        </div>

                        {dictationFeedback && (
                          <div className="p-4 rounded-xl bg-white/[0.04] border border-purple-300/25 space-y-2">
                            <div className="text-xs text-purple-200">
                              Độ chính xác:{' '}
                              <strong className="text-cyan-300 text-sm">
                                {dictationFeedback.score}%
                              </strong>
                            </div>
                            <div className="font-cn text-xl tracking-wider flex flex-wrap gap-1">
                              {dictationFeedback.chars.map((item, i) => (
                                <span
                                  key={i}
                                  className={
                                    item.status === 'ok'
                                      ? 'text-emerald-400'
                                      : item.status === 'wrong'
                                      ? 'text-rose-400 underline decoration-wavy'
                                      : 'text-amber-300/70'
                                  }
                                >
                                  {item.char}
                                </span>
                              ))}
                            </div>
                            <p className="text-xs text-purple-200/70">
                              {
                                currentLesson.sentences[dictationIndex]
                                  ?.pinyin
                              }{' '}
                              —{' '}
                              {
                                currentLesson.sentences[dictationIndex]
                                  ?.meaning
                              }
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* MODE 3: Shadowing Voice Practice with Compare Waveform Mode */}
                    {studioMode === 'shadowing' && (
                      <ShadowingWorkspace
                        sentences={currentLesson.sentences}
                        activeSentenceIdx={dictationIndex}
                        onSelectSentenceIdx={(idx) => setDictationIndex(idx)}
                        playbackRate={playbackRate}
                        speakChinese={speakChinese}
                        onShowToast={showToast}
                      />
                    )}

                    {/* FREEHAND DRAWING HTML5 CANVAS OVERLAY */}
                    <canvas
                      ref={drawCanvasRef}
                      onPointerDown={handlePointerDownCanvas}
                      onPointerMove={handlePointerMoveCanvas}
                      onPointerUp={handlePointerUpCanvas}
                      className={`absolute inset-0 w-full h-full z-20 ${
                        drawTool !== 'none'
                          ? 'pointer-events-auto cursor-crosshair'
                          : 'pointer-events-none'
                      }`}
                    />
                  </div>
                </section>

                {/* RIGHT SPLIT PANEL: "note (có định dạng), ảnh, pdf" (Hidden when left doc panel is in full-width mode) */}
                {docPanelSize !== 'full' && (
                  <section className="glass-panel p-3.5 flex flex-col min-h-0 relative">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h2 className="text-[15px] font-semibold text-white leading-snug">
                        note (có định dạng), ảnh, pdf
                      </h2>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={insertTimestampIntoNote}
                          title="Chèn mốc thời gian đang phát vào ghi chú"
                          className="px-2 py-0.5 rounded-md text-[11px] font-mono-code bg-cyan-400/15 border border-cyan-400/35 text-cyan-200 hover:bg-cyan-400/25 transition-colors"
                        >
                          + [{formatTime(currentTime)}]
                        </button>
                        <button
                          type="button"
                          onClick={() => noteImageInputRef.current?.click()}
                          className="text-purple-200/70 hover:text-white p-1"
                          title="Tùy chọn ghi chú"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Formatting Bar: B I U S | 🖼️ đính kèm (Matches Mockup 1) */}
                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-purple-300/25 mb-2.5">
                      <button
                        type="button"
                        onClick={() => applyRichFormat('bold')}
                        className="w-6 h-6 rounded hover:bg-white/10 font-bold text-xs text-purple-100"
                        title="In đậm (Ctrl+B)"
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onClick={() => applyRichFormat('italic')}
                        className="w-6 h-6 rounded hover:bg-white/10 italic font-serif text-xs text-purple-100"
                        title="In nghiêng (Ctrl+I)"
                      >
                        I
                      </button>
                      <button
                        type="button"
                        onClick={() => applyRichFormat('underline')}
                        className="w-6 h-6 rounded hover:bg-white/10 underline text-xs text-purple-100"
                        title="Gạch chân (Ctrl+U)"
                      >
                        U
                      </button>
                      <button
                        type="button"
                        onClick={() => applyRichFormat('strikeThrough')}
                        className="w-6 h-6 rounded hover:bg-white/10 line-through text-xs text-purple-100"
                        title="Gạch ngang chữ"
                      >
                        S
                      </button>

                      <div className="w-[1px] h-3.5 bg-purple-300/25 mx-1.5" />

                      <button
                        type="button"
                        onClick={() => noteImageInputRef.current?.click()}
                        className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-white/10 text-xs text-purple-200/90 hover:text-white transition-colors"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-purple-300" />
                        <span>đính kèm</span>
                      </button>
                    </div>

                    {/* Editable Rich Text Area + Embedded Thumbnail Preview Box */}
                    <div className="flex-1 min-h-0 flex flex-col justify-between overflow-y-auto custom-scroll pr-1">
                      <div
                        ref={richNoteRef}
                        contentEditable
                        suppressContentEditableWarning
                        onClick={handleRichNoteClick}
                        onBlur={(e) => {
                          const html = e.currentTarget.innerHTML;
                          setLessons((prev) =>
                            prev.map((l) =>
                              l.id === currentLesson.id
                                ? { ...l, noteHtml: html }
                                : l
                            )
                          );
                        }}
                        className="text-[14px] text-purple-100/90 leading-relaxed space-y-2.5 focus:outline-none min-h-[140px]"
                      />

                      {/* Attached Images or Interactive Wireframe Card matching bottom-right of Mockup 1 */}
                      <div className="mt-2 flex items-end justify-between gap-2">
                        <div className="flex flex-wrap gap-2">
                          {noteAttachments.map((att) => (
                            <div
                              key={att.id}
                              className="relative group rounded-lg overflow-hidden border border-purple-300/30 w-24 h-16 bg-black/40"
                            >
                              <img
                                src={att.url}
                                alt={att.name}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setNoteAttachments((prev) =>
                                    prev.filter((x) => x.id !== att.id)
                                  )
                                }
                                className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/70 text-white text-[10px] flex items-center justify-center opacity-0 group-hover:opacity-100"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>

                        {/* Wireframe Document/Image Slot from Mockup 1 (Clickable to upload image/PDF) */}
                        <button
                          type="button"
                          onClick={() => noteImageInputRef.current?.click()}
                          title="Nhấn để đính kèm hình ảnh hoặc sơ đồ tư duy bài học"
                          className="ml-auto w-28 rounded-xl p-2 bg-white/[0.04] border border-purple-300/25 hover:border-cyan-400/50 transition-all text-left shrink-0"
                        >
                          <div className="w-10 h-1 rounded-full bg-purple-300/30 mb-1.5" />
                          <div className="w-full h-9 rounded border border-purple-300/25 relative overflow-hidden mb-1.5 flex items-center justify-center">
                            <svg
                              viewBox="0 0 100 50"
                              className="w-full h-full stroke-purple-300/25"
                              strokeWidth="1"
                            >
                              <line x1="0" y1="0" x2="100" y2="50" />
                              <line x1="100" y1="0" x2="0" y2="50" />
                            </svg>
                          </div>
                          <div className="space-y-1">
                            <div className="w-full h-1 rounded-full bg-purple-300/25" />
                            <div className="w-4/6 h-1 rounded-full bg-purple-300/25" />
                          </div>
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>

              {/* BOTTOM QUICK NOTES STRIP: "note phụ" — Compact single-line strip to maximize document area */}
              <section className="glass-panel px-3.5 py-1.5 shrink-0 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
                  <h3 className="text-[13.5px] font-semibold text-white shrink-0">
                    note phụ
                  </h3>

                  {currentLesson.quickChips.map((chip, idx) => (
                    <button
                      key={`${chip}-${idx}`}
                      type="button"
                      onClick={() => {
                        if (richNoteRef.current) {
                          richNoteRef.current.innerHTML += `<p>• ${chip}</p>`;
                          showToast(
                            `Đã chèn "${chip}" lên Không gian ghi chú chính`
                          );
                        }
                      }}
                      className="px-2.5 py-0.5 rounded-lg bg-white/[0.07] hover:bg-purple-500/25 border border-purple-300/20 text-[12px] text-purple-100/90 transition-colors"
                      title="Nhấn để đưa cụm này vào Không gian ghi chú chính"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {showQuickChipInput ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newChipText.trim()) return;
                        setLessons((prev) =>
                          prev.map((l) =>
                            l.id === currentLesson.id
                              ? {
                                  ...l,
                                  quickChips: [
                                    newChipText.trim(),
                                    ...l.quickChips
                                  ]
                                }
                              : l
                          )
                        );
                        setNewChipText('');
                        setShowQuickChipInput(false);
                        showToast('Đã lưu thẻ ghi chú nhanh!');
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={newChipText}
                        onChange={(e) => setNewChipText(e.target.value)}
                        placeholder="Nhập ghi chú nhanh + Enter..."
                        autoFocus
                        className="px-2.5 py-0.5 rounded-full text-xs bg-white/10 border border-cyan-400/50 text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="text-xs px-2 py-0.5 rounded-full bg-cyan-400/25 text-cyan-200"
                      >
                        Lưu
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowQuickChipInput(true)}
                      className="text-xs text-purple-200/75 hover:text-cyan-300 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm thẻ nhanh</span>
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* =================================================================
              SCREEN 3: KHO TỪ VỰNG & THẺ NHỚ FLASHCARD SRS (Ảnh 3)
             ================================================================= */}
          {activeView === 'vocab' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[240px_1fr_260px] gap-3">
              {/* LEFT PANE: + Thêm từ mới & Vocabulary Category Tree */}
              <aside className="glass-panel p-3.5 flex flex-col min-h-0">
                <div className="rounded-xl p-3 text-center border border-purple-400/40 bg-gradient-to-b from-purple-500/20 to-purple-900/20 mb-4">
                  <button
                    type="button"
                    onClick={() => setIsAddVocabOpen(true)}
                    className="w-full py-1.5 px-3 rounded-lg font-medium text-sm text-white flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4 text-purple-200" />
                    <span>Thêm từ mới</span>
                  </button>
                  <p className="text-[11px] text-purple-200/70 mt-0.5">
                    Kéo thả file MP3 hoặc link Video
                  </p>
                </div>

                {/* Vocabulary Folder Tree matching Mockup 3 */}
                <div className="flex-1 overflow-y-auto custom-scroll pr-1 space-y-1 text-[13px]">
                  <button
                    type="button"
                    onClick={() => setVocabCategory('all')}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      vocabCategory === 'all'
                        ? 'bg-purple-500/25 text-white font-medium'
                        : 'text-purple-100/80 hover:bg-white/5'
                    }`}
                  >
                    <Folder className="w-4 h-4 text-purple-300 shrink-0" />
                    <span>Tất cả từ vựng</span>
                  </button>

                  <div className="tree-branch space-y-1">
                    <button
                      type="button"
                      onClick={() => setVocabCategory('hsk3')}
                      className="tree-node-line w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-white font-medium hover:bg-white/5"
                    >
                      <FolderOpen className="w-4 h-4 text-purple-400 fill-purple-400/30 shrink-0" />
                      <span>Từ vựng HSK 3</span>
                    </button>

                    <div className="tree-branch space-y-1">
                      {[
                        { id: 'hsk3', label: 'Từ vựng HSK 3' },
                        { id: 'hard', label: 'Từ khó nghe sai' },
                        { id: 'flashcard', label: 'Từ thẻ nhớ' }
                      ].map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setVocabCategory(sub.id)}
                          className={`tree-node-line w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                            vocabCategory === sub.id
                              ? 'bg-purple-500/30 text-cyan-300 font-medium'
                              : 'text-purple-200/75 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <Folder className="w-3.5 h-3.5 text-purple-300/70 shrink-0" />
                          <span>{sub.label}</span>
                        </button>
                      ))}
                    </div>

                    {[
                      { id: 'daily', label: 'Giao tiếp hàng ngày' },
                      { id: 'due', label: 'Cần ôn tập' },
                      { id: 'learning', label: 'Đang học' },
                      { id: 'mastered', label: 'Đã thuộc' }
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setVocabCategory(cat.id)}
                        className={`tree-node-line w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                          vocabCategory === cat.id
                            ? 'bg-purple-500/30 text-cyan-300 font-medium'
                            : 'text-purple-200/75 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <Folder className="w-3.5 h-3.5 text-purple-300/70 shrink-0" />
                        <span>{cat.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </aside>

              {/* CENTER PANE: Không gian ôn tập Flashcard + Danh sách từ vựng chi tiết */}
              <section className="glass-panel p-4 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto custom-scroll pr-1.5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="editorial-heading text-[22px] text-white">
                      Không gian ôn tập Flashcard
                    </h2>
                    <MoreHorizontal className="w-4 h-4 text-purple-200/60" />
                  </div>

                  {/* Glowing Pink-Purple Translucent Flashcard Box matching Mockup 3 */}
                  {!activeFlashcard ? (
                    <div className="rounded-2xl border border-dashed border-purple-300/30 bg-white/[0.03] p-6 text-center mb-4 space-y-2.5">
                      <p className="text-sm font-medium text-white">
                        Chưa có từ vựng nào trong kho Flashcard
                      </p>
                      <p className="text-xs text-purple-200/70">
                        Nhấn vào từ bất kỳ trong phụ đề bài nghe để lưu hoặc bấm nút bên dưới để tự thêm từ mới.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsAddVocabOpen(true)}
                        className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-500/40 to-cyan-400/30 border border-cyan-400/45 text-white"
                      >
                        + Thêm từ mới
                      </button>
                    </div>
                  ) : (
                    <div className="mb-4">
                      <div
                        className="relative rounded-2xl p-6 text-center border border-pink-300/40"
                        style={{
                          background:
                            'linear-gradient(145deg, rgba(168, 85, 247, 0.28) 0%, rgba(236, 72, 153, 0.18) 55%, rgba(34, 211, 238, 0.14) 100%)',
                          boxShadow:
                            '0 12px 32px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.2)'
                        }}
                      >
                        {/* Top-Right Speaker Button */}
                        <button
                          type="button"
                          onClick={() =>
                            speakChinese(activeFlashcard.hanzi, 0.85)
                          }
                          title="Phát âm từ vựng (zh-CN)"
                          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-transform hover:scale-105"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>

                        {/* Large Chinese Hanzi */}
                        <div className="font-cn text-[42px] font-bold text-white tracking-wide leading-tight">
                          {activeFlashcard.hanzi}
                        </div>

                        {/* Pinyin */}
                        <div className="text-[16px] text-purple-100/90 mt-1">
                          {activeFlashcard.pinyin}
                        </div>

                        {/* Meaning */}
                        <div className="text-[17px] font-medium text-white mt-1.5 mb-5">
                          {activeFlashcard.meaning}
                        </div>

                        {/* Embedded Context Audio Pill Player with Mini Pink-Cyan Waveform */}
                        <div className="max-w-lg mx-auto rounded-xl bg-[#140f2d]/70 border border-purple-300/25 px-4 py-2.5 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              speakChinese(
                                activeFlashcard.contextSentence ||
                                  activeFlashcard.hanzi,
                                0.9
                              );
                              showToast(
                                `Đang phát câu ngữ cảnh: "${activeFlashcard.contextSentence}"`
                              );
                            }}
                            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
                            title="Nghe đoạn âm thanh ngữ cảnh gốc"
                          >
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          </button>

                          <span className="font-mono-code text-xs text-purple-200/80 shrink-0">
                            {formatTime(activeFlashcard.contextTime)}
                          </span>

                          {/* Animated/Stylized Pink-to-Cyan Mini Waveform matching Mockup 3 */}
                          <div className="flex-1 flex items-center justify-center gap-[2px] h-6 overflow-hidden">
                            {Array.from({ length: 48 }, (_, i) => {
                              const ratio = i / 48;
                              const hPct =
                                20 +
                                Math.sin(ratio * Math.PI) *
                                  Math.abs(Math.sin(i * 0.7)) *
                                  75;
                              const isCyanSide = ratio > 0.55;
                              return (
                                <span
                                  key={i}
                                  style={{ height: `${hPct}%` }}
                                  className={`w-[2.5px] rounded-full ${
                                    isCyanSide
                                      ? 'bg-cyan-300/85'
                                      : 'bg-pink-400/85'
                                  }`}
                                />
                              );
                            })}
                          </div>

                          <span className="font-mono-code text-xs text-purple-200/80 shrink-0">
                            {formatTime(activeFlashcard.contextEndTime)}
                          </span>
                        </div>
                      </div>

                      {/* 3 SRS Rating Buttons: Quên rồi | Mơ hồ | Đã nhớ (Matches Mockup 3) */}
                      <div className="grid grid-cols-3 gap-3 mt-3">
                        <button
                          type="button"
                          onClick={() => handleSrsRate('again')}
                          className="py-2.5 px-4 rounded-xl text-sm font-medium bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 transition-all"
                        >
                          Quên rồi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSrsRate('hard')}
                          className="py-2.5 px-4 rounded-xl text-sm font-medium bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 transition-all"
                        >
                          Mơ hồ
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSrsRate('good')}
                          className="py-2.5 px-4 rounded-xl text-sm font-medium bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/60 text-cyan-100 shadow-[0_0_15px_rgba(34,211,238,0.2)] transition-all"
                        >
                          Đã nhớ
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Detailed Vocabulary Table matching Mockup 3 */}
                  <div className="flex items-center justify-between mt-6 mb-2.5">
                    <h2 className="editorial-heading text-[22px] text-white">
                      Danh sách từ vựng chi tiết
                    </h2>
                    <MoreHorizontal className="w-4 h-4 text-purple-200/60" />
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-purple-300/20 text-[12px] text-purple-200/70 font-medium">
                          <th className="py-2.5 px-2">Chữ Hán</th>
                          <th className="py-2.5 px-2">Pinyin</th>
                          <th className="py-2.5 px-2">Nghĩa</th>
                          <th className="py-2.5 px-2">độ khó</th>
                          <th className="py-2.5 px-2">Ôn tập</th>
                          <th className="py-2.5 px-2">Ngày ôn tập</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-purple-300/10 text-[13.5px]">
                        {filteredVocab.map((item, idx) => {
                          const isCurrent =
                            activeFlashcard && activeFlashcard.id === item.id;
                          return (
                            <tr
                              key={item.id}
                              onClick={() => {
                                setActiveFlashcardIdx(idx);
                                speakChinese(item.hanzi, 0.9);
                              }}
                              className={`cursor-pointer transition-colors ${
                                isCurrent
                                  ? 'bg-purple-500/20'
                                  : 'hover:bg-white/[0.04]'
                              }`}
                            >
                              <td className="py-3 px-2 font-cn text-[18px] font-semibold text-white">
                                {item.hanzi}
                              </td>
                              <td className="py-3 px-2 text-purple-100/85">
                                {item.pinyin}
                              </td>
                              <td className="py-3 px-2 text-white/90">
                                {item.meaning}
                              </td>
                              <td className="py-3 px-2">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                    item.level === 'HSK 3'
                                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                                      : 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                                  }`}
                                >
                                  {item.level}
                                </span>
                              </td>
                              <td className="py-3 px-2 text-purple-200/80 font-mono-code text-xs">
                                {item.reps} tập
                              </td>
                              <td className="py-3 px-2 text-purple-200/80 font-mono-code text-xs">
                                {item.dueDate}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>

              {/* RIGHT PANE: Bookmark Context Panel (Matches Mockup 3) */}
              <aside className="glass-panel p-4 flex flex-col min-h-0">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[16px] font-semibold text-white">
                    Bookmark
                  </h2>
                  <MoreHorizontal className="w-4 h-4 text-purple-200/60" />
                </div>

                <div className="flex-1 overflow-y-auto custom-scroll space-y-3 pr-1">
                  {currentLesson.marks.map((mark, idx) => (
                    <button
                      key={mark.id}
                      type="button"
                      onClick={() => {
                        setActiveView('studio');
                        seekTo(mark.time);
                        togglePlayPause(true);
                      }}
                      className="w-full text-left p-2.5 rounded-xl hover:bg-white/[0.06] border border-transparent hover:border-purple-300/30 transition-all relative pl-6"
                    >
                      <span className="absolute left-2 top-3.5 bottom-2 w-[1px] bg-purple-300/20" />
                      {idx === 0 ? (
                        <Bookmark className="w-3.5 h-3.5 text-purple-400 fill-purple-400 absolute left-0.5 top-3" />
                      ) : (
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24] absolute left-1 top-3.5" />
                      )}
                      <div className="font-mono-code text-[13px] font-semibold text-amber-300 mb-1">
                        {formatTime(mark.time)}
                      </div>
                      <p className="text-[12.5px] text-purple-100/80 leading-relaxed">
                        {mark.note}
                      </p>
                    </button>
                  ))}
                </div>
              </aside>
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          PERSISTENT BOTTOM GLOBAL AUDIO PLAYER DOCK (All 3 Screens)
         ===================================================================== */}
      <footer
        className="relative z-20 glass-panel mx-3.5 mb-2.5 h-[58px] px-4 flex items-center gap-4 shrink-0"
        aria-label="Thanh điều khiển âm thanh toàn cục"
      >
        {/* Left Playback Buttons: |<  (Play)  (10s)  >| */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const prev = [...currentLesson.sentences]
                .reverse()
                .find((s) => s.start < currentTime - 1);
              seekTo(prev ? prev.start : 0);
            }}
            title="Câu trước"
            className="w-8 h-8 rounded-full flex items-center justify-center text-purple-200/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => togglePlayPause()}
            title="Phát / Tạm dừng (Phím Space)"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-purple-300/40 flex items-center justify-center text-white shadow-[0_0_16px_rgba(192,132,252,0.35)] transition-transform active:scale-95"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => seekTo(currentTime - 3)}
            title="Tua lùi 3 giây (Alt + Mũi tên trái)"
            className="w-8 h-8 rounded-full flex items-center justify-center text-purple-200/80 hover:text-white hover:bg-white/10 transition-colors relative"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="text-[8px] font-mono-code font-bold absolute mt-0.5">
              10
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = currentLesson.sentences.find(
                (s) => s.start > currentTime + 0.5
              );
              if (next) seekTo(next.start);
            }}
            title="Câu tiếp theo"
            className="w-8 h-8 rounded-full flex items-center justify-center text-purple-200/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <span className="hidden sm:inline-block font-mono-code text-xs text-purple-200/80 ml-1">
            {formatTime(currentTime)} / {formatTime(currentLesson.duration)}
          </span>
        </div>

        {/* Center Interactive Pink-Purple-Cyan Waveform Canvas */}
        <div
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(
              0,
              Math.min(1, (e.clientX - rect.left) / rect.width)
            );
            seekTo(ratio * currentLesson.duration);
          }}
          className="relative flex-1 h-[40px] cursor-pointer rounded-xl overflow-hidden flex items-center"
          title="Nhấp vào sóng âm để tua đến vị trí bất kỳ"
        >
          <canvas ref={waveformCanvasRef} className="w-full h-full block" />

          {/* A-B Loop Highlight Region */}
          {abLoop.active && abLoop.a !== null && abLoop.b !== null && (
            <div
              className="absolute top-0 bottom-0 bg-amber-400/20 border-x-2 border-amber-300 pointer-events-none"
              style={{
                left: `${(abLoop.a / Math.max(1, currentLesson.duration)) * 100}%`,
                width: `${
                  ((abLoop.b - abLoop.a) /
                    Math.max(1, currentLesson.duration)) *
                  100
                }%`
              }}
            />
          )}
        </div>

        {/* Right Controls: Tua 3s | Lặp A-B | Tốc độ 1.0x (Matches All 3 Mockups) */}
        <div className="flex items-center gap-3 shrink-0 text-[13px] text-purple-100/85">
          <button
            type="button"
            onClick={() => {
              seekTo(currentTime - 3);
              showToast('Đã tua lùi 3 giây');
            }}
            className="px-2.5 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
          >
            Tua 3s
          </button>

          <button
            type="button"
            onClick={toggleAbLoop}
            className={`px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap ${
              abLoop.active
                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 font-medium'
                : 'hover:bg-white/10 hover:text-white'
            }`}
          >
            Lặp A-B
          </button>

          <button
            type="button"
            onClick={cycleSpeed}
            className="px-2.5 py-1 rounded-lg hover:bg-white/10 hover:text-cyan-300 transition-colors font-mono-code whitespace-nowrap relative flex items-center gap-1"
          >
            <span>Tốc độ {playbackRate.toFixed(1)}x</span>
          </button>
        </div>
      </footer>

      {/* =====================================================================
          POPOVER & MODALS (Word Dictionary, Add Bookmark, Add Vocab, Hotkeys)
         ===================================================================== */}

      {/* Instant Chinese Word Lookup Popover */}
      {wordPopover.visible && (
        <div
          style={{ left: wordPopover.x, top: wordPopover.y }}
          className="fixed z-50 w-64 glass-panel-glow p-3.5 shadow-2xl animate-in fade-in duration-150"
        >
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <div className="flex items-baseline gap-2">
              <span className="font-cn text-2xl font-bold text-amber-300">
                {wordPopover.word}
              </span>
              <span className="text-xs text-cyan-300 font-medium">
                {wordPopover.pinyin}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setWordPopover((prev) => ({ ...prev, visible: false }))
              }
              className="text-purple-200/60 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-purple-100/90 mb-3 leading-relaxed">
            {wordPopover.meaning}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => speakChinese(wordPopover.word, 0.85)}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1"
            >
              <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
              <span>Phát âm</span>
            </button>
            <button
              type="button"
              onClick={handleSaveWordToVocab}
              className="flex-1 py-1 px-2.5 rounded-lg bg-gradient-to-r from-purple-500/45 to-cyan-400/35 border border-cyan-400/50 text-xs font-medium text-white hover:brightness-110"
            >
              + Lưu Flashcard
            </button>
          </div>
        </div>
      )}

      {/* Modal: Add Bookmark at Current Timestamp */}
      {isBookmarkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmAddBookmark}
            className="glass-panel-glow w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                Ghim Bookmark tại mốc {formatTime(currentTime)}
              </h3>
              <button
                type="button"
                onClick={() => setIsBookmarkModalOpen(false)}
                className="text-purple-200/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-purple-200/80">
                Loại mốc đánh dấu:
              </label>
              <div className="flex gap-2">
                {[
                  { id: 'gold', label: 'Từ vựng / Highlight (Vàng)' },
                  { id: 'cyan', label: 'Ngữ pháp hay (Cyan)' },
                  { id: 'danger', label: 'Khó nghe / Nối âm (Đỏ)' }
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setBookmarkColorInput(
                        c.id as 'gold' | 'cyan' | 'danger'
                      )
                    }
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-all ${
                      bookmarkColorInput === c.id
                        ? 'border-white bg-white/15 text-white'
                        : 'border-purple-300/20 bg-white/5 text-purple-200/70'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-purple-200/80 mb-1">
                Ghi chú cho mốc thời gian này:
              </label>
              <textarea
                rows={3}
                value={bookmarkNoteInput}
                onChange={(e) => setBookmarkNoteInput(e.target.value)}
                placeholder="Ví dụ: Chỗ này đọc nối âm nhanh, từ mới 多美的茶..."
                autoFocus
                className="w-full rounded-xl bg-black/40 border border-purple-300/30 p-3 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsBookmarkModalOpen(false)}
                className="px-4 py-1.5 rounded-xl text-xs bg-white/10 text-purple-200"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-500 to-cyan-500 text-white"
              >
                Lưu Bookmark
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add New Vocabulary Word */}
      {isAddVocabOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newVocabForm.hanzi.trim()) return;
              const entry: VocabItem = {
                id: `v-${Date.now()}`,
                hanzi: newVocabForm.hanzi.trim(),
                pinyin: newVocabForm.pinyin.trim() || 'zhōngwén',
                meaning: newVocabForm.meaning.trim() || 'Từ vựng tự thêm',
                level: newVocabForm.level,
                reps: 0,
                dueDate: '08/07/23',
                status: 'new',
                category: 'hsk3',
                contextTime: Math.floor(currentTime),
                contextEndTime: currentLesson.duration,
                lessonId: currentLesson.id,
                contextSentence: newVocabForm.hanzi.trim()
              };
              setVocabList((prev) => [entry, ...prev]);
              setNewVocabForm({
                hanzi: '',
                pinyin: '',
                meaning: '',
                level: 'HSK 3'
              });
              setIsAddVocabOpen(false);
              showToast(`Đã thêm từ "${entry.hanzi}" vào kho Flashcard!`);
            }}
            className="glass-panel-glow w-full max-w-md p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                Thêm từ vựng mới vào Flashcard SRS
              </h3>
              <button
                type="button"
                onClick={() => setIsAddVocabOpen(false)}
                className="text-purple-200/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-purple-200/80 mb-1">
                Chữ Hán (ví dụ: 坚持):
              </label>
              <input
                type="text"
                required
                value={newVocabForm.hanzi}
                onChange={(e) =>
                  setNewVocabForm((prev) => ({
                    ...prev,
                    hanzi: e.target.value
                  }))
                }
                placeholder="Nhập chữ Hán..."
                className="w-full rounded-xl bg-black/40 border border-purple-300/30 px-3 py-2 font-cn text-base text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-purple-200/80 mb-1">
                  Pinyin:
                </label>
                <input
                  type="text"
                  value={newVocabForm.pinyin}
                  onChange={(e) =>
                    setNewVocabForm((prev) => ({
                      ...prev,
                      pinyin: e.target.value
                    }))
                  }
                  placeholder="jiānchí"
                  className="w-full rounded-xl bg-black/40 border border-purple-300/30 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs text-purple-200/80 mb-1">
                  Cấp độ:
                </label>
                <select
                  value={newVocabForm.level}
                  onChange={(e) =>
                    setNewVocabForm((prev) => ({
                      ...prev,
                      level: e.target.value as 'HSK 3' | 'HSK 4'
                    }))
                  }
                  className="w-full rounded-xl bg-[#14102b] border border-purple-300/30 px-3 py-2 text-sm text-white focus:outline-none"
                >
                  <option value="HSK 3">HSK 3</option>
                  <option value="HSK 4">HSK 4</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-purple-200/80 mb-1">
                Nghĩa tiếng Việt:
              </label>
              <input
                type="text"
                value={newVocabForm.meaning}
                onChange={(e) =>
                  setNewVocabForm((prev) => ({
                    ...prev,
                    meaning: e.target.value
                  }))
                }
                placeholder="Kiên trì, bền bỉ"
                className="w-full rounded-xl bg-black/40 border border-purple-300/30 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddVocabOpen(false)}
                className="px-4 py-1.5 rounded-xl text-xs bg-white/10 text-purple-200"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-500 to-cyan-500 text-white"
              >
                Thêm vào kho từ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Import Link Video / Custom Transcript */}
      {isImportLinkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!importLinkTitle.trim()) return;
              const sents = importLinkScript.trim()
                ? parseSrtOrTxtToSentences(importLinkScript)
                : [];
              const newLesson: LessonItem = {
                id: `link-${Date.now()}`,
                title: importLinkTitle.trim(),
                folder: 'hsk3-1-5',
                source: 'VIDEO',
                tags: [],
                status: 'unheard',
                progress: 0,
                duration: Math.max(60, sents.length * 8),
                dateAdded: 'Vừa thêm',
                isRecent: true,
                audioUrl: null,
                marks: [],
                sentences: sents,
                noteHtml: '',
                quickChips: []
              };
              setLessons((prev) => [newLesson, ...prev]);
              setCurrentLessonId(newLesson.id);
              setIsImportLinkModalOpen(false);
              setImportLinkTitle('');
              setImportLinkScript('');
              setActiveView('studio');
              showToast(`Đã tạo bài nghe "${newLesson.title}"!`);
            }}
            className="glass-panel-glow w-full max-w-md p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                Nhập Link Video / Văn bản Tiếng Trung
              </h3>
              <button
                type="button"
                onClick={() => setIsImportLinkModalOpen(false)}
                className="text-purple-200/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-purple-200/80 mb-1">
                Tên bài nghe hoặc Link Video:
              </label>
              <input
                type="text"
                required
                value={importLinkTitle}
                onChange={(e) => setImportLinkTitle(e.target.value)}
                placeholder="Ví dụ: Vlog Du lịch Hàng Châu - HSK 3"
                className="w-full rounded-xl bg-black/40 border border-purple-300/30 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs text-purple-200/80 mb-1">
                Dán nội dung phụ đề chữ Hán hoặc SRT (tự động tách từ):
              </label>
              <textarea
                rows={4}
                value={importLinkScript}
                onChange={(e) => setImportLinkScript(e.target.value)}
                placeholder="我们在听这首歌，多美的茶。&#10;我每天练习中文，准备考试。"
                className="w-full rounded-xl bg-black/40 border border-purple-300/30 p-3 font-cn text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsImportLinkModalOpen(false)}
                className="px-4 py-1.5 rounded-xl text-xs bg-white/10 text-purple-200"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-500 to-cyan-500 text-white"
              >
                Tạo bài & Vào học
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Keyboard Shortcuts */}
      {isHotkeysOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel-glow w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                Phím tắt luyện nghe rảnh tay — XingListen
              </h3>
              <button
                type="button"
                onClick={() => setIsHotkeysOpen(false)}
                className="text-purple-200/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-2.5 text-xs text-purple-100">
              <li className="flex items-center justify-between py-1 border-b border-purple-300/15">
                <span>Phát / Tạm dừng âm thanh</span>
                <kbd className="px-2 py-0.5 rounded bg-white/10 font-mono-code text-cyan-300">
                  Space
                </kbd>
              </li>
              <li className="flex items-center justify-between py-1 border-b border-purple-300/15">
                <span>Tua lùi / Tua tiến 3 giây</span>
                <kbd className="px-2 py-0.5 rounded bg-white/10 font-mono-code text-cyan-300">
                  Alt + ← / →
                </kbd>
              </li>
              <li className="flex items-center justify-between py-1 border-b border-purple-300/15">
                <span>Tăng / Giảm tốc độ phát 0.1x</span>
                <kbd className="px-2 py-0.5 rounded bg-white/10 font-mono-code text-cyan-300">
                  ↑ / ↓
                </kbd>
              </li>
              <li className="flex items-center justify-between py-1">
                <span>Ghim nhanh Bookmark tại giây hiện tại</span>
                <kbd className="px-2 py-0.5 rounded bg-white/10 font-mono-code text-amber-300">
                  Ctrl + B
                </kbd>
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Fullscreen Document Viewer Modal (PDF / Image) */}
      {fullscreenAsset && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col p-3">
          <div className="glass-panel-glow flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 bg-[#120e24]/95 border-b border-purple-300/20 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {fullscreenAsset.type === 'pdf' ? (
                  <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-cyan-300 shrink-0" />
                )}
                <span className="text-sm font-semibold text-white truncate">
                  {fullscreenAsset.name}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setFullscreenAsset(null)}
                  className="px-3 py-1 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 border border-purple-300/30 text-white flex items-center gap-1.5"
                >
                  <Minimize2 className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Thu nhỏ về khung học</span>
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 bg-black/70 flex items-center justify-center overflow-auto">
              {fullscreenAsset.type === 'pdf' ? (
                <iframe
                  src={
                    fullscreenAsset.url.includes('#')
                      ? fullscreenAsset.url
                      : `${fullscreenAsset.url}#view=FitH&navpanes=0`
                  }
                  title={fullscreenAsset.name}
                  className="w-full h-full bg-white border-0"
                />
              ) : (
                <img
                  src={fullscreenAsset.url}
                  alt={fullscreenAsset.name}
                  className="max-w-full max-h-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unified Multi-Asset Lesson Create & Edit Modal (MP3 + PDF + Images + Transcript) */}
      <LessonEditorModal
        isOpen={isLessonEditorOpen}
        editingLesson={editingLessonItem}
        defaultFolder={selectedFolder}
        onClose={() => {
          setIsLessonEditorOpen(false);
          setEditingLessonItem(null);
        }}
        onSaveLesson={handleSaveLessonFromModal}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 right-5 z-50 glass-panel-glow px-4 py-2.5 text-xs font-medium text-white border-cyan-400/60 shadow-[0_8px_28px_rgba(0,0,0,0.6)] flex items-center gap-2"
        >
          <span className="w-2 h-2 rounded-full bg-cyan-300 shadow-[0_0_8px_#22d3ee]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
