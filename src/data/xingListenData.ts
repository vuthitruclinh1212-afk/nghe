export interface DictEntry {
  pinyin: string;
  meaning: string;
  level?: string;
}

export interface TimelineMark {
  id: string;
  time: number; // in seconds
  color: 'gold' | 'cyan' | 'danger' | 'purple';
  title: string;
  note: string;
}

export interface TranscriptSentence {
  id: string;
  start: number;
  end: number;
  tokens: string[];
  pinyin: string;
  meaning: string;
  highlightToken?: string;
}

export interface LessonAsset {
  id: string;
  type: 'pdf' | 'image';
  name: string;
  url: string;
}

export interface LessonItem {
  id: string;
  title: string;
  folder: string;
  source: 'MP3' | 'VIDEO' | 'SRT';
  tags: Array<{ label: string; color: 'gold' | 'cyan' | 'pink' }>;
  status: 'done' | 'in-progress' | 'unheard';
  progress: number;
  duration: number;
  dateAdded: string;
  isRecent?: boolean;
  audioUrl: string | null;
  audioFileName?: string;
  assets?: LessonAsset[];
  rawTranscript?: string;
  marks: TimelineMark[];
  sentences: TranscriptSentence[];
  noteHtml: string;
  quickChips: string[];
}

export interface VocabItem {
  id: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  level: 'HSK 3' | 'HSK 4' | 'HSK 3+';
  reps: number;
  dueDate: string;
  status: 'new' | 'learning' | 'mastered';
  category: 'hsk3' | 'hard' | 'flashcard' | 'daily';
  contextTime: number;
  contextEndTime: number;
  lessonId: string;
  contextSentence: string;
}

export const MINI_DICT: Record<string, DictEntry> = {
  '我们': { pinyin: 'wǒmen', meaning: 'Chúng tôi, chúng ta (Đại từ)', level: 'HSK 1' },
  '在': { pinyin: 'zài', meaning: 'Đang, ở tại (Phó từ / Giới từ)', level: 'HSK 1' },
  '听': { pinyin: 'tīng', meaning: 'Nghe, lắng nghe (Động từ)', level: 'HSK 1' },
  '这': { pinyin: 'zhè', meaning: 'Này, đây (Đại từ chỉ thị)', level: 'HSK 1' },
  '首': { pinyin: 'shǒu', meaning: 'Bài, bản (Lượng từ cho bài hát, thơ)', level: 'HSK 3' },
  '歌': { pinyin: 'gē', meaning: 'Bài hát, ca khúc (Danh từ)', level: 'HSK 2' },
  '多': { pinyin: 'duō', meaning: 'Biết bao, nhiều (Phó từ cảm thán)', level: 'HSK 2' },
  '美': { pinyin: 'měi', meaning: 'Đẹp, thơm ngon, tuyệt vời (Tính từ)', level: 'HSK 3' },
  '的': { pinyin: 'de', meaning: 'Của, mà (Trợ từ kết cấu)', level: 'HSK 1' },
  '茶': { pinyin: 'chá', meaning: 'Trà, nước chè (Danh từ)', level: 'HSK 1' },
  '我': { pinyin: 'wǒ', meaning: 'Tôi, mình (Đại từ)', level: 'HSK 1' },
  '看': { pinyin: 'kàn', meaning: 'Xem, nhìn, đọc (Động từ)', level: 'HSK 1' },
  '笔': { pinyin: 'bǐ', meaning: 'Cây bút, nét bút (Danh từ)', level: 'HSK 3' },
  '记': { pinyin: 'jì', meaning: 'Ghi chép, nhớ (Động từ)', level: 'HSK 3' },
  '写': { pinyin: 'xiě', meaning: 'Viết, soạn (Động từ)', level: 'HSK 1' },
  '成': { pinyin: 'chéng', meaning: 'Thành, trở thành, hoàn thành (Động từ)', level: 'HSK 3' },
  '了': { pinyin: 'le', meaning: 'Rồi, đã (Trợ từ ngữ khí)', level: 'HSK 1' },
  '准备': { pinyin: 'zhǔnbèi', meaning: 'Chuẩn bị, sẵn sàng (Động từ)', level: 'HSK 2' },
  '中文': { pinyin: 'Zhōngwén', meaning: 'Tiếng Trung Quốc (Danh từ)', level: 'HSK 2' },
  '每天': { pinyin: 'měitiān', meaning: 'Mỗi ngày, hàng ngày (Danh từ)', level: 'HSK 2' },
  '练习': { pinyin: 'liànxí', meaning: 'Luyện tập, thực hành (Động từ)', level: 'HSK 3' },
  '朋友': { pinyin: 'péngyou', meaning: 'Bạn bè, người bạn (Danh từ)', level: 'HSK 1' },
  '咖啡': { pinyin: 'kāfēi', meaning: 'Cà phê (Danh từ)', level: 'HSK 2' },
  '喜欢': { pinyin: 'xǐhuan', meaning: 'Thích, yêu thích (Động từ)', level: 'HSK 1' },
  '考试': { pinyin: 'kǎoshì', meaning: 'Kỳ thi, kiểm tra (Danh từ / Động từ)', level: 'HSK 2' },
  '喝': { pinyin: 'hē', meaning: 'Uống (Động từ)', level: 'HSK 1' },
  '愉快': { pinyin: 'yúkuài', meaning: 'Vui vẻ, thoải mái, dễ chịu (Tính từ)', level: 'HSK 4' },
  '手册': { pinyin: 'shǒucè', meaning: 'Sổ tay, cẩm nang hướng dẫn (Danh từ)', level: 'HSK 4' },
  '导演': { pinyin: 'dǎoyǎn', meaning: 'Đạo diễn, chỉ đạo diễn xuất (Danh từ)', level: 'HSK 4' },
  '虽然': { pinyin: 'suīrán', meaning: 'Tuy rằng, mặc dù (Liên từ)', level: 'HSK 2' },
  '但是': { pinyin: 'dànshì', meaning: 'Nhưng, thế nhưng (Liên từ)', level: 'HSK 2' },
  '放弃': { pinyin: 'fàngqì', meaning: 'Từ bỏ, bỏ cuộc (Động từ)', level: 'HSK 4' },
  '你好': { pinyin: 'nǐhǎo', meaning: 'Xin chào (Thán từ)', level: 'HSK 1' },
  '想': { pinyin: 'xiǎng', meaning: 'Muốn, nhớ, suy nghĩ (Động từ)', level: 'HSK 1' },
  '点': { pinyin: 'diǎn', meaning: 'Gọi món, giờ, chút (Động từ / Lượng từ)', level: 'HSK 1' },
  '一杯': { pinyin: 'yìbēi', meaning: 'Một cốc, một ly (Số lượng từ)', level: 'HSK 2' },
  '热': { pinyin: 'rè', meaning: 'Nóng, ấm (Tính từ)', level: 'HSK 1' },
  '需要': { pinyin: 'xūyào', meaning: 'Cần, yêu cầu (Động từ)', level: 'HSK 3' },
  '什么': { pinyin: 'shénme', meaning: 'Cái gì (Đại từ nghi vấn)', level: 'HSK 1' },
  '安静': { pinyin: 'ānjìng', meaning: 'Yên tĩnh, tĩnh lặng (Tính từ)', level: 'HSK 3' },
  '发音': { pinyin: 'fāyīn', meaning: 'Phát âm, ngữ âm (Danh từ / Động từ)', level: 'HSK 3' },
  '清楚': { pinyin: 'qīngchu', meaning: 'Rõ ràng, mạch lạc (Tính từ)', level: 'HSK 3' }
};

// Empty fallback object used only when no lessons exist yet
export const EMPTY_LESSON_PLACEHOLDER: LessonItem = {
  id: 'empty',
  title: 'Chưa có bài nghe',
  folder: 'hsk3-1-5',
  source: 'MP3',
  tags: [],
  status: 'unheard',
  progress: 0,
  duration: 0,
  dateAdded: '—',
  isRecent: false,
  audioUrl: null,
  audioFileName: '',
  assets: [],
  rawTranscript: '',
  marks: [],
  sentences: [],
  noteHtml: '',
  quickChips: []
};

export const INITIAL_LESSONS: LessonItem[] = [];
export const INITIAL_VOCAB: VocabItem[] = [];

export function segmentChineseText(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const dictKeys = Object.keys(MINI_DICT).sort((a, b) => b.length - a.length);
  const tokens: string[] = [];
  let i = 0;
  while (i < clean.length) {
    let matched = '';
    for (const key of dictKeys) {
      if (clean.startsWith(key, i)) {
        matched = key;
        break;
      }
    }
    if (matched) {
      tokens.push(matched);
      i += matched.length;
    } else {
      tokens.push(clean[i]);
      i += 1;
    }
  }
  return tokens;
}

export function generateAutoPinyin(tokens: string[]): string {
  const parts: string[] = [];
  for (const t of tokens) {
    if (MINI_DICT[t]) {
      parts.push(MINI_DICT[t].pinyin);
    } else if (!/^[，。？！、,.!?\s]$/.test(t)) {
      parts.push(t);
    }
  }
  return parts.join(' ');
}

export function parseSrtOrTxtToSentences(content: string): TranscriptSentence[] {
  const lines = content
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sentences: TranscriptSentence[] = [];
  let currentStart = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\d+$/.test(line)) continue;
    const timeMatch = line.match(
      /(\d{2}):(\d{2}):(\d{2})[,.]\d+\s*-->\s*(\d{2}):(\d{2}):(\d{2})/
    );
    if (timeMatch) {
      const startSec =
        Number(timeMatch[1]) * 3600 +
        Number(timeMatch[2]) * 60 +
        Number(timeMatch[3]);
      const endSec =
        Number(timeMatch[4]) * 3600 +
        Number(timeMatch[5]) * 60 +
        Number(timeMatch[6]);
      const nextText =
        lines[i + 1] && !lines[i + 1].includes('-->')
          ? lines[++i]
          : '';
      if (nextText) {
        const tokens = segmentChineseText(nextText);
        sentences.push({
          id: `srt-${Date.now()}-${sentences.length + 1}`,
          start: startSec,
          end: Math.max(startSec + 4, endSec),
          tokens,
          pinyin: generateAutoPinyin(tokens),
          meaning: ''
        });
      }
    } else {
      // Allow optional format: "汉字 | pinyin | nghĩa" or plain Chinese text
      const parts = line.split('|').map((p) => p.trim());
      const hanziPart = parts[0];
      const tokens = segmentChineseText(hanziPart);
      const customPinyin = parts[1] || generateAutoPinyin(tokens);
      const customMeaning = parts[2] || '';

      sentences.push({
        id: `txt-${Date.now()}-${sentences.length + 1}`,
        start: currentStart,
        end: currentStart + 7,
        tokens,
        pinyin: customPinyin,
        meaning: customMeaning
      });
      currentStart += 7;
    }
  }

  return sentences;
}

export function sentencesToRawTranscript(sentences: TranscriptSentence[]): string {
  return sentences
    .map((s) => {
      const hanzi = s.tokens.join('');
      const hasCustomPinyin = s.pinyin && s.pinyin.trim().length > 0;
      const hasMeaning = s.meaning && s.meaning.trim().length > 0;
      if (hasMeaning) {
        return `${hanzi} | ${s.pinyin} | ${s.meaning}`;
      }
      if (hasCustomPinyin && s.pinyin !== generateAutoPinyin(s.tokens)) {
        return `${hanzi} | ${s.pinyin}`;
      }
      return hanzi;
    })
    .join('\n');
}
