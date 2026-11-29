import React, { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  FileText,
  Image as ImageIcon,
  Music,
  Plus,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  LessonAsset,
  LessonItem,
  parseSrtOrTxtToSentences,
  sentencesToRawTranscript
} from '../data/xingListenData';

interface LessonEditorModalProps {
  isOpen: boolean;
  editingLesson: LessonItem | null; // null = create new lesson
  defaultFolder?: string;
  onClose: () => void;
  onSaveLesson: (lesson: LessonItem, decodedPeaks?: number[]) => void;
}

export default function LessonEditorModal({
  isOpen,
  editingLesson,
  defaultFolder = 'hsk3-1-5',
  onClose,
  onSaveLesson
}: LessonEditorModalProps) {
  const [title, setTitle] = useState<string>('');
  const [folder, setFolder] = useState<string>(defaultFolder);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string>('');
  const [duration, setDuration] = useState<number>(120);
  const [decodedPeaks, setDecodedPeaks] = useState<number[] | undefined>(
    undefined
  );
  const [assets, setAssets] = useState<LessonAsset[]>([]);
  const [rawText, setRawText] = useState<string>('');
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);

  const mixedInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const pdfImageInputRef = useRef<HTMLInputElement | null>(null);
  const textFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingLesson) {
      setTitle(editingLesson.title);
      setFolder(editingLesson.folder || defaultFolder);
      setAudioUrl(editingLesson.audioUrl);
      setAudioFileName(
        editingLesson.audioFileName ||
          (editingLesson.audioUrl ? `${editingLesson.title}.mp3` : '')
      );
      setDuration(editingLesson.duration || 120);
      setAssets(editingLesson.assets || []);
      setRawText(
        editingLesson.rawTranscript !== undefined &&
          editingLesson.rawTranscript !== ''
          ? editingLesson.rawTranscript
          : sentencesToRawTranscript(editingLesson.sentences)
      );
      setDecodedPeaks(undefined);
    } else {
      setTitle('');
      setFolder(defaultFolder === 'all' ? 'hsk3-1-5' : defaultFolder);
      setAudioUrl(null);
      setAudioFileName('');
      setDuration(120);
      setAssets([]);
      setRawText('');
      setDecodedPeaks(undefined);
    }
  }, [isOpen, editingLesson, defaultFolder]);

  if (!isOpen) return null;

  const decodeAudioFile = async (file: File) => {
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    setAudioFileName(file.name);
    setTitle((prev) =>
      prev.trim() ? prev : file.name.replace(/\.[^.]+$/, '')
    );

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const tempCtx = new AudioCtx();
        const arrayBuf = await file.arrayBuffer();
        const audioBuf = await tempCtx.decodeAudioData(arrayBuf);
        setDuration(Math.max(5, Math.round(audioBuf.duration)));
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
        setDecodedPeaks(peaks);
        await tempCtx.close();
      }
    } catch {
      // Fallback duration if decode fails
    }
  };

  const handleBatchFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    const newAssets: LessonAsset[] = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      if (
        file.type.startsWith('audio/') ||
        /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(lower)
      ) {
        await decodeAudioFile(file);
      } else if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
        const url = URL.createObjectURL(file);
        newAssets.push({
          id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: 'pdf',
          name: file.name,
          url
        });
        setTitle((prev) =>
          prev.trim() ? prev : file.name.replace(/\.[^.]+$/, '')
        );
      } else if (
        file.type.startsWith('image/') ||
        /\.(png|jpg|jpeg|webp|gif)$/i.test(lower)
      ) {
        const url = URL.createObjectURL(file);
        newAssets.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: 'image',
          name: file.name,
          url
        });
        setTitle((prev) =>
          prev.trim() ? prev : file.name.replace(/\.[^.]+$/, '')
        );
      } else if (/\.(srt|txt|vtt)$/i.test(lower) || file.type === 'text/plain') {
        const content = await file.text();
        setRawText((prev) =>
          prev.trim() ? `${prev.trim()}\n${content.trim()}` : content.trim()
        );
        setTitle((prev) =>
          prev.trim() ? prev : file.name.replace(/\.[^.]+$/, '')
        );
      }
    }

    if (newAssets.length > 0) {
      setAssets((prev) => [...prev, ...newAssets]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSentences = rawText.trim()
      ? parseSrtOrTxtToSentences(rawText)
      : [];

    const finalTitle =
      title.trim() ||
      (audioFileName ? audioFileName.replace(/\.[^.]+$/, '') : '') ||
      (assets[0]?.name ? assets[0].name.replace(/\.[^.]+$/, '') : '') ||
      `Bài học ${new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit'
      })}`;

    const computedDuration = audioUrl
      ? duration
      : Math.max(30, parsedSentences.length * 7);

    // Build automatic tags showing what's inside the lesson
    const pdfCount = assets.filter((a) => a.type === 'pdf').length;
    const imgCount = assets.filter((a) => a.type === 'image').length;
    const autoTags: Array<{ label: string; color: 'gold' | 'cyan' | 'pink' }> =
      [];
    if (audioUrl) {
      autoTags.push({ label: 'MP3', color: 'cyan' });
    }
    if (pdfCount > 0) {
      autoTags.push({ label: `${pdfCount} PDF`, color: 'gold' });
    }
    if (imgCount > 0) {
      autoTags.push({ label: `${imgCount} Ảnh`, color: 'gold' });
    }
    if (parsedSentences.length > 0) {
      autoTags.push({
        label: `${parsedSentences.length} câu văn bản`,
        color: 'cyan'
      });
    }

    const savedLesson: LessonItem = editingLesson
      ? {
          ...editingLesson,
          title: finalTitle,
          folder,
          source: audioUrl ? 'MP3' : assets.length > 0 ? 'VIDEO' : 'SRT',
          tags: autoTags,
          duration: computedDuration,
          audioUrl,
          audioFileName: audioUrl ? audioFileName : '',
          assets,
          rawTranscript: rawText,
          sentences: parsedSentences
        }
      : {
          id: `lesson-${Date.now()}`,
          title: finalTitle,
          folder,
          source: audioUrl ? 'MP3' : assets.length > 0 ? 'VIDEO' : 'SRT',
          tags: autoTags,
          status: 'unheard',
          progress: 0,
          duration: computedDuration,
          dateAdded: 'Vừa thêm',
          isRecent: true,
          audioUrl,
          audioFileName: audioUrl ? audioFileName : '',
          assets,
          rawTranscript: rawText,
          marks: [],
          sentences: parsedSentences,
          noteHtml: '',
          quickChips: []
        };

    onSaveLesson(savedLesson, decodedPeaks);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="glass-panel-glow w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-purple-300/35 shadow-[0_20px_60px_rgba(0,0,0,0.75)]"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-purple-300/20 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base md:text-lg font-semibold text-white">
              {editingLesson
                ? `Chỉnh sửa / Thêm bớt tài liệu: ${editingLesson.title}`
                : 'Tạo bài học mới (MP3 + PDF + Ảnh + Văn bản)'}
            </h3>
            <p className="text-xs text-purple-200/70 mt-0.5">
              Bạn có thể thêm cùng lúc file âm thanh MP3, đề PDF, hình ảnh và văn bản phụ đề, hoặc sửa/xóa bất cứ lúc nào.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-purple-200 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hidden Inputs */}
        <input
          ref={mixedInputRef}
          type="file"
          multiple
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.pdf,image/*,.srt,.txt"
          className="hidden"
          onChange={(e) => {
            handleBatchFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg"
          className="hidden"
          onChange={(e) => {
            handleBatchFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={pdfImageInputRef}
          type="file"
          multiple
          accept=".pdf,application/pdf,image/*"
          className="hidden"
          onChange={(e) => {
            handleBatchFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={textFileInputRef}
          type="file"
          multiple
          accept=".srt,.txt,text/plain"
          className="hidden"
          onChange={(e) => {
            handleBatchFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto custom-scroll space-y-4 flex-1">
          {/* Unified Multi-file Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              handleBatchFiles(e.dataTransfer.files);
            }}
            onClick={() => mixedInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl p-4 border-2 border-dashed text-center transition-all ${
              isDraggingOver
                ? 'border-cyan-400 bg-cyan-400/20'
                : 'border-purple-300/35 bg-purple-500/10 hover:border-cyan-400/60 hover:bg-purple-500/15'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-cyan-300 font-medium text-sm">
              <Upload className="w-4 h-4" />
              <span>
                Chọn hoặc kéo thả cùng lúc nhiều tệp (MP3, PDF, Ảnh, SRT/TXT)
              </span>
            </div>
            <p className="text-[11px] text-purple-200/70 mt-1">
              Hệ thống sẽ tự động phân loại âm thanh, đề PDF, hình ảnh và tách câu tiếng Trung cho bạn.
            </p>
          </div>

          {/* Title & Folder Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-purple-200/85 mb-1">
                Tên bài nghe / bài học:
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nhập tên bài (ví dụ: Bài 05 - Đề nghe HSK 3)..."
                className="w-full rounded-xl bg-black/40 border border-purple-300/30 px-3.5 py-2 text-sm text-white placeholder-purple-300/40 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-purple-200/85 mb-1">
                Thư mục lưu:
              </label>
              <select
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="w-full rounded-xl bg-[#14102b] border border-purple-300/30 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="hsk3-1-5">Bài 1 - 5 (HSK 3)</option>
                <option value="hsk3-1-6">Bài 1 - 6 (HSK 3)</option>
                <option value="hsk3-audio">File nghe bài khóa</option>
                <option value="lesson-2-4">Bài 2 - 4</option>
                <option value="lesson-3-5">Bài 3 - 5</option>
              </select>
            </div>
          </div>

          {/* 1. Audio File Section (MP3 / WAV) */}
          <div className="rounded-xl bg-white/[0.04] border border-purple-300/20 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileAudio className="w-4 h-4 text-cyan-300" />
                <span className="text-xs font-semibold text-white">
                  1. Tệp âm thanh (MP3 / WAV / M4A)
                </span>
              </div>
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-400/40 text-cyan-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{audioUrl ? 'Đổi file MP3 khác' : 'Chọn file MP3'}</span>
              </button>
            </div>

            {audioUrl ? (
              <div className="flex items-center justify-between gap-3 bg-black/35 border border-purple-300/25 rounded-lg px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Music className="w-4 h-4 text-amber-300 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">
                      {audioFileName || 'Tệp âm thanh đã tải lên'}
                    </p>
                    <p className="text-[11px] text-purple-200/65">
                      Thời lượng: {Math.floor(duration / 60)}:
                      {String(duration % 60).padStart(2, '0')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAudioUrl(null);
                    setAudioFileName('');
                  }}
                  className="px-2.5 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs flex items-center gap-1 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa MP3</span>
                </button>
              </div>
            ) : (
              <p className="text-xs text-purple-200/60">
                Chưa có tệp âm thanh. Bạn có thể học chỉ với PDF/Ảnh/Văn bản hoặc thêm MP3 bất cứ lúc nào.
              </p>
            )}
          </div>

          {/* 2. PDF & Images Section */}
          <div className="rounded-xl bg-white/[0.04] border border-purple-300/20 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-300" />
                <span className="text-xs font-semibold text-white">
                  2. Tài liệu PDF, Đề bài & Hình ảnh ({assets.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => pdfImageInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm PDF / Ảnh</span>
              </button>
            </div>

            {assets.length === 0 ? (
              <p className="text-xs text-purple-200/60">
                Chưa có tệp PDF hoặc hình ảnh đính kèm.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {assets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between gap-2 bg-black/35 border border-purple-300/25 rounded-lg p-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {asset.type === 'image' ? (
                        <img
                          src={asset.url}
                          alt={asset.name}
                          className="w-10 h-10 rounded object-cover border border-purple-300/30 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded bg-amber-500/20 border border-amber-400/40 flex flex-col items-center justify-center shrink-0 text-amber-200">
                          <FileText className="w-4 h-4" />
                          <span className="text-[8px] font-mono-code font-bold">
                            PDF
                          </span>
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          {asset.name}
                        </p>
                        <p className="text-[10px] text-purple-200/60 uppercase">
                          {asset.type === 'pdf' ? 'Tài liệu PDF' : 'Hình ảnh'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setAssets((prev) =>
                          prev.filter((item) => item.id !== asset.id)
                        )
                      }
                      className="p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 shrink-0"
                      title="Xóa tệp này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Transcript / Text Section */}
          <div className="rounded-xl bg-white/[0.04] border border-purple-300/20 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-purple-300" />
                <span className="text-xs font-semibold text-white">
                  3. Văn bản / Phụ đề tiếng Trung (Tự động tách từ & Pinyin)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => textFileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-purple-500/25 hover:bg-purple-500/35 border border-purple-300/35 text-purple-100 flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" />
                  <span>Chèn từ file .SRT / .TXT</span>
                </button>
                {rawText.trim() && (
                  <button
                    type="button"
                    onClick={() => setRawText('')}
                    className="px-2 py-1 rounded-lg text-xs bg-rose-500/15 hover:bg-rose-500/25 text-rose-200"
                  >
                    Xóa văn bản
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                'Nhập hoặc dán văn bản tiếng Trung (mỗi câu 1 dòng).\nCó thể nhập riêng chữ Hán hoặc theo mẫu: Chữ Hán | Pinyin | Nghĩa Việt\nVí dụ:\n我们在听这首歌，多美的茶。 | wǒmen zài tīng zhè shǒu gē | Chúng tôi đang nghe bài hát này'
              }
              className="w-full rounded-xl bg-black/45 border border-purple-300/30 p-3 font-cn text-sm text-white placeholder-purple-300/40 focus:outline-none focus:border-cyan-400 leading-relaxed"
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-purple-300/20 bg-black/30 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-purple-200/70">
            {audioUrl ? '✓ Có MP3  ' : ''}
            {assets.length > 0 ? `✓ ${assets.length} PDF/Ảnh  ` : ''}
            {rawText.trim()
              ? `✓ ${
                  rawText
                    .trim()
                    .split('\n')
                    .filter((l) => l.trim()).length
                } dòng văn bản`
              : ''}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium bg-white/10 hover:bg-white/15 text-purple-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-500 to-cyan-500 hover:brightness-110 text-white shadow-[0_0_18px_rgba(34,211,238,0.3)]"
            >
              {editingLesson ? 'Lưu thay đổi' : 'Tạo bài học & Mở ngay'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
