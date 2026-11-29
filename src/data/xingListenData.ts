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

export const INITIAL_LESSONS: LessonItem[] = [
  {
    id: 'l1',
    title: 'Bài 1: Gặp gỡ bạn mới',
    folder: 'hsk3-1-5',
    source: 'MP3',
    tags: [
      { label: 'HSK 3', color: 'gold' },
      { label: 'Đời sống', color: 'gold' },
      { label: 'Video', color: 'cyan' }
    ],
    status: 'in-progress',
    progress: 38,
    duration: 250,
    dateAdded: '10% ngày thêm',
    isRecent: true,
    audioUrl: null,
    marks: [
      {
        id: 'm1',
        time: 83, // 01:23
        color: 'gold',
        title: '01:23',
        note: 'Ghi chú tóm tắt với từ vựng Đa mỹ (多美的茶) được lưu gần đây...'
      },
      {
        id: 'm2',
        time: 111, // 01:51
        color: 'cyan',
        title: '01:51',
        note: 'Ngữ pháp: Cấu trúc 在 + Động từ chỉ hành động đang diễn ra.'
      },
      {
        id: 'm3',
        time: 225, // 03:45
        color: 'gold',
        title: '03:45',
        note: 'Ghi chú tóm tắt với dạng học cùng nối âm thanh 3 biến điệu...'
      }
    ],
    sentences: [
      {
        id: 's1',
        start: 0,
        end: 7,
        tokens: ['我们', '在', '听', '这', '首', '歌', '，', '多', '美', '的', '茶', '。'],
        pinyin: 'wǒmen zài tīng zhè shǒu gē, duō měi de chá.',
        meaning: 'Chúng ta đang nghe bài hát này, tách trà thơm ngon biết bao.',
        highlightToken: '多美的茶'
      },
      {
        id: 's2',
        start: 7,
        end: 15,
        tokens: ['我', '看', '笔', '记', '写', '成', '了', '。'],
        pinyin: 'wǒ kàn bǐjì xiě chéng le.',
        meaning: 'Tôi xem bản ghi chép đã được viết hoàn thành rồi.'
      },
      {
        id: 's3',
        start: 15,
        end: 23,
        tokens: ['我', '每天', '练习', '中文', '，', '准备', '考试', '。'],
        pinyin: 'wǒ měitiān liànxí Zhōngwén, zhǔnbèi kǎoshì.',
        meaning: 'Tôi luyện tập tiếng Trung mỗi ngày để chuẩn bị cho kỳ thi.'
      },
      {
        id: 's4',
        start: 23,
        end: 31,
        tokens: ['朋友', '喜欢', '喝', '咖啡', '，', '发音', '很', '清楚', '。'],
        pinyin: 'péngyou xǐhuan hē kāfēi, fāyīn hěn qīngchu.',
        meaning: 'Người bạn thích uống cà phê, phát âm rất rõ ràng.'
      }
    ],
    noteHtml: `<p><strong>KHÔNG GIAN GHI CHÚ CHÍNH</strong></p><p>Nhấn vào bất kỳ từ tiếng Trung nào bên trái để tra từ điển tức thì, hoặc bấm chèn mốc thời gian để nhảy trực tiếp đến đoạn âm thanh.</p><p>Các dòng chữ tự biên soạn, đính kèm hình ảnh tài liệu nhỏ để người học thoải mái mà không lo thiếu chỗ. Ví dụ mốc <span class="note-ts-chip" data-time="83">[01:23]</span> chú ý biến điệu thanh 3 của <em>shǒu</em> và <em>měi</em>.</p>`,
    quickChips: ['ghi chú nhanh', 'lịch sử hoặc bài nhỏ', 'ghi chú soạn nhanh', 'biến điệu thanh 3 [01:23]']
  },
  {
    id: 'l2',
    title: 'Bài 2: Chuyện quán trà Bắc Kinh',
    folder: 'hsk3-1-5',
    source: 'MP3',
    tags: [
      { label: 'HSK 3+', color: 'gold' },
      { label: 'Tốc độ nhanh', color: 'cyan' }
    ],
    status: 'in-progress',
    progress: 65,
    duration: 215,
    dateAdded: 'Hôm nay',
    isRecent: true,
    audioUrl: null,
    marks: [
      {
        id: 'm2-1',
        time: 42,
        color: 'cyan',
        title: '00:42',
        note: 'Cách gọi đồ uống tự nhiên tại quán cà phê & trà đạo.'
      },
      {
        id: 'm2-2',
        time: 128,
        color: 'gold',
        title: '02:08',
        note: 'Từ vựng HSK 4: 愉快 (yúkuài - vui vẻ, dễ chịu).'
      }
    ],
    sentences: [
      {
        id: 's2-1',
        start: 0,
        end: 7,
        tokens: ['你好', '，', '我', '想', '点', '一杯', '热', '咖啡', '。'],
        pinyin: 'nǐhǎo, wǒ xiǎng diǎn yìbēi rè kāfēi.',
        meaning: 'Xin chào, tôi muốn gọi một ly cà phê nóng.'
      },
      {
        id: 's2-2',
        start: 7,
        end: 15,
        tokens: ['这里', '很', '安静', '，', '我们', '聊天', '很', '愉快', '。'],
        pinyin: 'zhèlǐ hěn ānjìng, wǒmen liáotiān hěn yúkuài.',
        meaning: 'Ở đây rất yên tĩnh, chúng tôi trò chuyện rất vui vẻ.'
      }
    ],
    noteHtml: `<p><strong>GHI CHÚ BÀI 2 — QUÁN TRÀ BẮC KINH</strong></p><p>Chú ý lượng từ <strong>一杯 (yìbēi)</strong> khi đi với thanh 1 đọc thành thanh 4. Nghe lại mốc <span class="note-ts-chip" data-time="42">[00:42]</span>.</p>`,
    quickChips: ['lượng từ 一杯', 'ngữ điệu câu hỏi', 'tốc độ nhanh 1.25x']
  },
  {
    id: 'l3',
    title: 'Bài 2: Chữa gần hạn & Ngữ âm',
    folder: 'hsk3-1-6',
    source: 'MP3',
    tags: [
      { label: 'HSK 3', color: 'gold' },
      { label: 'Đời sống', color: 'gold' },
      { label: 'Video', color: 'cyan' }
    ],
    status: 'done',
    progress: 100,
    duration: 190,
    dateAdded: 'Hôm qua',
    isRecent: true,
    audioUrl: null,
    marks: [
      {
        id: 'm3-1',
        time: 83,
        color: 'gold',
        title: '01:23',
        note: 'Phân biệt âm bật hơi p/t/k và âm cuốn lưỡi zh/ch/sh.'
      }
    ],
    sentences: [
      {
        id: 's3-1',
        start: 0,
        end: 8,
        tokens: ['每天', '坚持', '听', '中文', '，', '发音', '会', '更', '清楚', '。'],
        pinyin: 'měitiān jiānchí tīng Zhōngwén, fāyīn huì gèng qīngchu.',
        meaning: 'Mỗi ngày kiên trì nghe tiếng Trung, phát âm sẽ càng rõ ràng hơn.'
      }
    ],
    noteHtml: `<p><strong>LUYỆN PHÁT ÂM CHUẨN</strong></p><p>Tập trung nghe âm cuốn lưỡi ở mốc <span class="note-ts-chip" data-time="83">[01:23]</span>.</p>`,
    quickChips: ['âm cuốn lưỡi', 'kiên trì 坚持']
  },
  {
    id: 'l4',
    title: 'Bài 3: Hãy tìm hàng sách cổ',
    folder: 'hsk3-audio',
    source: 'MP3',
    tags: [
      { label: 'HSK 3+', color: 'gold' },
      { label: 'Tốc độ nhanh', color: 'cyan' }
    ],
    status: 'in-progress',
    progress: 45,
    duration: 240,
    dateAdded: '2 ngày trước',
    isRecent: true,
    audioUrl: null,
    marks: [
      {
        id: 'm4-1',
        time: 95,
        color: 'cyan',
        title: '01:35',
        note: 'Từ mới: 手册 (shǒucè - sổ tay hướng dẫn).'
      }
    ],
    sentences: [
      {
        id: 's4-1',
        start: 0,
        end: 9,
        tokens: ['这', '本', '手册', '是', '年轻', '导演', '写', '的', '。'],
        pinyin: 'zhè běn shǒucè shì niánqīng dǎoyǎn xiě de.',
        meaning: 'Cuốn sổ tay này là do vị đạo diễn trẻ tuổi viết.'
      }
    ],
    noteHtml: `<p><strong>GHI CHÚ SÁCH CỔ & ĐẠO DIỄN</strong></p><p>Cấu trúc nhấn mạnh <strong>是...的</strong> dùng để làm rõ người thực hiện hành động.</p>`,
    quickChips: ['cấu trúc 是...的', '手册 sổ tay']
  },
  {
    id: 'l5',
    title: 'Bài 1: Cận trang hẳn mới (Bản đầy đủ)',
    folder: 'lesson-2-4',
    source: 'MP3',
    tags: [
      { label: 'HSK 3', color: 'gold' },
      { label: 'Tốc độ nhanh', color: 'cyan' }
    ],
    status: 'in-progress',
    progress: 72,
    duration: 265,
    dateAdded: '3 ngày trước',
    isRecent: false,
    audioUrl: null,
    marks: [
      {
        id: 'm5-1',
        time: 83,
        color: 'gold',
        title: '01:23',
        note: 'Đoạn hội thoại mở đầu bài khóa chính.'
      }
    ],
    sentences: [
      {
        id: 's5-1',
        start: 0,
        end: 8,
        tokens: ['虽然', '很', '忙', '，', '但是', '我们', '不能', '放弃', '练习', '。'],
        pinyin: 'suīrán hěn máng, dànshì wǒmen bùnéng fàngqì liànxí.',
        meaning: 'Tuy rất bận nhưng chúng ta không thể từ bỏ việc luyện tập.'
      }
    ],
    noteHtml: `<p><strong>BÀI KHÓA MỞ RỘNG</strong></p><p>Cặp liên từ <strong>虽然...但是...</strong> (Tuy... nhưng...).</p>`,
    quickChips: ['虽然...但是...', 'không bỏ cuộc']
  },
  {
    id: 'l6',
    title: 'Bài 2: Đặn gửi văn bản & Thảo luận',
    folder: 'lesson-3-5',
    source: 'MP3',
    tags: [
      { label: 'HSK 3', color: 'gold' },
      { label: 'Tốc độ nhanh', color: 'cyan' }
    ],
    status: 'unheard',
    progress: 15,
    duration: 300,
    dateAdded: '4 ngày trước',
    isRecent: false,
    audioUrl: null,
    marks: [],
    sentences: [
      {
        id: 's6-1',
        start: 0,
        end: 7,
        tokens: ['请', '问', '您', '需要', '准备', '什么', '材料', '？'],
        pinyin: 'qǐngwèn nín xūyào zhǔnbèi shénme cáiliào?',
        meaning: 'Xin hỏi ngài cần chuẩn bị những tài liệu gì?'
      }
    ],
    noteHtml: `<p><strong>GHI CHÚ THẢO LUẬN</strong></p><p>Chưa có ghi chú chi tiết. Nhấn <em>+ Chèn mốc giờ</em> khi nghe.</p>`,
    quickChips: ['tài liệu 材料']
  },
  {
    id: 'l7',
    title: 'Bài 4: Nguyên bài luyện nghe tổng hợp',
    folder: 'audio-text',
    source: 'MP3',
    tags: [
      { label: 'Đời sống', color: 'gold' },
      { label: 'Tốc độ nhanh', color: 'cyan' }
    ],
    status: 'done',
    progress: 100,
    duration: 280,
    dateAdded: 'Tuần trước',
    isRecent: false,
    audioUrl: null,
    marks: [
      {
        id: 'm7-1',
        time: 225,
        color: 'gold',
        title: '03:45',
        note: 'Tổng kết từ vựng trọng tâm cuối bài.'
      }
    ],
    sentences: [
      {
        id: 's7-1',
        start: 0,
        end: 8,
        tokens: ['我们', '在', '听', '这', '首', '歌', '，', '多', '美', '的', '茶', '。'],
        pinyin: 'wǒmen zài tīng zhè shǒu gē, duō měi de chá.',
        meaning: 'Chúng ta đang nghe bài hát này, tách trà thơm ngon biết bao.'
      }
    ],
    noteHtml: `<p><strong>TỔNG HỢP BÀI 4</strong></p><p>Đã hoàn thành 100% bài nghe và ôn tập Flashcard.</p>`,
    quickChips: ['đã hoàn thành', 'ôn tập HSK 3']
  }
];

export const INITIAL_VOCAB: VocabItem[] = [
  {
    id: 'v1',
    hanzi: '准备',
    pinyin: 'zhǔnbèi',
    meaning: 'Chuẩn bị, sẵn sàng',
    level: 'HSK 3',
    reps: 0,
    dueDate: '08/07/23',
    status: 'new',
    category: 'hsk3',
    contextTime: 83, // 01:23
    contextEndTime: 225, // 03:45
    lessonId: 'l1',
    contextSentence: '我每天练习中文，准备考试。'
  },
  {
    id: 'v2',
    hanzi: '愉快',
    pinyin: 'yúkuài',
    meaning: 'Vui vẻ, thoải mái',
    level: 'HSK 4',
    reps: 3,
    dueDate: '08/07/23',
    status: 'learning',
    category: 'hard',
    contextTime: 111,
    contextEndTime: 215,
    lessonId: 'l2',
    contextSentence: '这里很安静，我们聊天很愉快。'
  },
  {
    id: 'v3',
    hanzi: '手册',
    pinyin: 'shǒucè',
    meaning: 'Sổ tay, cẩm nang',
    level: 'HSK 4',
    reps: 1,
    dueDate: '06/07/23',
    status: 'learning',
    category: 'flashcard',
    contextTime: 95,
    contextEndTime: 240,
    lessonId: 'l4',
    contextSentence: '这本手册是年轻导演写的。'
  },
  {
    id: 'v4',
    hanzi: '导演',
    pinyin: 'dǎoyǎn',
    meaning: 'Đạo diễn',
    level: 'HSK 4',
    reps: 0,
    dueDate: '06/07/23',
    status: 'new',
    category: 'hard',
    contextTime: 95,
    contextEndTime: 240,
    lessonId: 'l4',
    contextSentence: '这本手册是年轻导演写的。'
  },
  {
    id: 'v5',
    hanzi: '练习',
    pinyin: 'liànxí',
    meaning: 'Luyện tập, thực hành',
    level: 'HSK 3',
    reps: 4,
    dueDate: '10/07/23',
    status: 'mastered',
    category: 'hsk3',
    contextTime: 83,
    contextEndTime: 250,
    lessonId: 'l1',
    contextSentence: '我每天练习中文，准备考试。'
  },
  {
    id: 'v6',
    hanzi: '咖啡',
    pinyin: 'kāfēi',
    meaning: 'Cà phê',
    level: 'HSK 3',
    reps: 6,
    dueDate: '12/07/23',
    status: 'mastered',
    category: 'daily',
    contextTime: 42,
    contextEndTime: 215,
    lessonId: 'l2',
    contextSentence: '你好，我想点一杯热咖啡。'
  }
];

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
    const timeMatch = line.match(/(\d{2}):(\d{2}):(\d{2})[,.]\d+\s*-->\s*(\d{2}):(\d{2}):(\d{2})/);
    if (timeMatch) {
      const startSec =
        Number(timeMatch[1]) * 3600 + Number(timeMatch[2]) * 60 + Number(timeMatch[3]);
      const endSec =
        Number(timeMatch[4]) * 3600 + Number(timeMatch[5]) * 60 + Number(timeMatch[6]);
      const nextText = lines[i + 1] && !lines[i + 1].includes('-->') ? lines[++i] : '字幕内容';
      sentences.push({
        id: `srt-${sentences.length + 1}`,
        start: startSec,
        end: Math.max(startSec + 4, endSec),
        tokens: segmentChineseText(nextText),
        pinyin: 'Tự động tách từ từ phụ đề SRT',
        meaning: 'Nhấn vào từng từ chữ Hán để tra nghĩa và lưu vào Flashcard.'
      });
    } else {
      sentences.push({
        id: `txt-${sentences.length + 1}`,
        start: currentStart,
        end: currentStart + 7,
        tokens: segmentChineseText(line),
        pinyin: 'Phụ đề văn bản đã nhập',
        meaning: 'Nhấn vào từng chữ Hán để tra từ điển Hán - Việt.'
      });
      currentStart += 7;
    }
  }

  return sentences.length > 0
    ? sentences
    : [
        {
          id: 'default-1',
          start: 0,
          end: 8,
          tokens: ['我们', '在', '听', '这', '首', '歌', '，', '多', '美', '的', '茶', '。'],
          pinyin: 'wǒmen zài tīng zhè shǒu gē, duō měi de chá.',
          meaning: 'Chúng ta đang nghe bài hát này, tách trà thơm ngon biết bao.'
        }
      ];
}
