export type ClassicCategory =
  | 'poetry'
  | 'sutra'
  | 'classics'
  | 'japanese'
  | 'practice';

export interface ClassicWork {
  id: string;
  title: string;
  author: string;
  category: ClassicCategory;
  recommendedDirection: 'horizontal' | 'vertical';
  content: string;
}

export const CLASSIC_CATEGORY_LABELS: Record<ClassicCategory, string> = {
  poetry: '唐詩宋詞',
  sutra: '佛經抄經',
  classics: '國學經典',
  japanese: '日文假名與俳句',
  practice: '基礎練字',
};

export const CLASSIC_WORKS: ClassicWork[] = [
  // 唐詩宋詞
  {
    id: 'jingyesi',
    title: '靜夜思',
    author: '唐・李白',
    category: 'poetry',
    recommendedDirection: 'vertical',
    content: '床前明月光，疑是地上霜。舉頭望明月，低頭思故鄉。',
  },
  {
    id: 'chunxiao',
    title: '春曉',
    author: '唐・孟浩然',
    category: 'poetry',
    recommendedDirection: 'vertical',
    content: '春眠不覺曉，處處聞啼鳥。夜來風雨聲，花落知多少。',
  },
  {
    id: 'dengguanquelou',
    title: '登鸛雀樓',
    author: '唐・王之渙',
    category: 'poetry',
    recommendedDirection: 'vertical',
    content: '白日依山盡，黃河入海流。欲窮千里目，更上一層樓。',
  },
  {
    id: 'jiangxue',
    title: '江雪',
    author: '唐・柳宗元',
    category: 'poetry',
    recommendedDirection: 'vertical',
    content: '千山鳥飛絕，萬徑人蹤滅。孤舟簑笠翁，獨釣寒江雪。',
  },
  {
    id: 'shuidiaogetou',
    title: '水調歌頭（節選）',
    author: '宋・蘇軾',
    category: 'poetry',
    recommendedDirection: 'vertical',
    content:
      '明月幾時有，把酒問青天。不知天上宮闕，今夕是何年。但願人長久，千里共嬋娟。',
  },
  {
    id: 'lantingxu',
    title: '蘭亭集序（節選）',
    author: '晉・王羲之',
    category: 'poetry',
    recommendedDirection: 'vertical',
    content:
      '永和九年，歲在癸丑，暮春之初，會於會稽山陰之蘭亭，修禊事也。群賢畢至，少長咸集。',
  },

  // 佛經抄經
  {
    id: 'heart-sutra',
    title: '般若波羅蜜多心經',
    author: '唐・玄奘譯',
    category: 'sutra',
    recommendedDirection: 'vertical',
    content:
      '觀自在菩薩，行深般若波羅蜜多時，照見五蘊皆空，度一切苦厄。舍利子，色不異空，空不異色，色即是空，空即是色，受想行識，亦復如是。舍利子，是諸法空相，不生不滅，不垢不淨，不增不減。是故空中無色，無受想行識，無眼耳鼻舌身意，無色聲香味觸法，無眼界，乃至無意識界。無無明，亦無無明盡，乃至無老死，亦無老死盡。無苦集滅道，無智亦無得。以無所得故，菩提薩埵，依般若波羅蜜多故，心無罣礙，無罣礙故，無有恐怖，遠離顛倒夢想，究竟涅槃。三世諸佛，依般若波羅蜜多故，得阿耨多羅三藐三菩提。故知般若波羅蜜多，是大神咒，是大明咒，是無上咒，是無等等咒，能除一切苦，真實不虛。故說般若波羅蜜多咒，即說咒曰：揭諦揭諦，波羅揭諦，波羅僧揭諦，菩提薩埵訶。',
  },
  {
    id: 'diamond-sutra',
    title: '金剛經・四句偈',
    author: '姚秦・鳩摩羅什譯',
    category: 'sutra',
    recommendedDirection: 'vertical',
    content:
      '一切有為法，如夢幻泡影，如露亦如電，應作如是觀。凡所有相，皆是虛妄。若見諸相非相，即見如來。',
  },
  {
    id: 'great-compassion-note',
    title: '普賢行願品（節選）',
    author: '佛經經典',
    category: 'sutra',
    recommendedDirection: 'vertical',
    content:
      '一者禮敬諸佛，二者稱讚如來，三者廣修供養，四者懺悔業障，五者隨喜功德。',
  },

  // 國學經典
  {
    id: 'daodejing-1',
    title: '道德經・第一章',
    author: '春秋・老子',
    category: 'classics',
    recommendedDirection: 'vertical',
    content:
      '道可道，非常道；名可名，非常名。無名天地之始，有名萬物之母。故常無欲，以觀其妙；常有欲，以觀其徼。此兩者同出而異名，同謂之玄，玄之又玄，眾妙之門。',
  },
  {
    id: 'lunyu-1',
    title: '論語・學而篇',
    author: '春秋・孔子',
    category: 'classics',
    recommendedDirection: 'vertical',
    content:
      '子曰：學而時習之，不亦說乎？有朋自遠方來，不亦樂乎？人不知而不慍，不亦君子乎？',
  },
  {
    id: 'daxue',
    title: '大學（開篇）',
    author: '禮記',
    category: 'classics',
    recommendedDirection: 'vertical',
    content:
      '大學之道，在明明德，在親民，在止於至善。知止而後有定，定而後能靜，靜而後能安，安而後能慮，慮而後能得。',
  },
  {
    id: 'qianziwen',
    title: '千字文（開篇）',
    author: '南朝・周興嗣',
    category: 'classics',
    recommendedDirection: 'vertical',
    content:
      '天地玄黃，宇宙洪荒。日月盈昃，辰宿列張。寒來暑往，秋收冬藏。閏餘成歲，律呂調陽。雲騰致雨，露結為霜。',
  },

  // 日文平片假名與俳句
  {
    id: 'hiragana',
    title: '日文平假名 五十音',
    author: 'ひらがな',
    category: 'japanese',
    recommendedDirection: 'horizontal',
    content:
      'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
  },
  {
    id: 'katakana',
    title: '日文片假名 五十音',
    author: 'カタカナ',
    category: 'japanese',
    recommendedDirection: 'horizontal',
    content:
      'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン',
  },
  {
    id: 'iroha',
    title: '伊呂波歌（いろは歌）',
    author: '日本古典',
    category: 'japanese',
    recommendedDirection: 'vertical',
    content:
      'いろはにほへとちりぬるをわかよたれそつねならむうゐのおくやまけふこえてあさきゆめみしゑひもせす',
  },
  {
    id: 'basho-haiku',
    title: '松尾芭蕉・俳句選',
    author: '江戶・松尾芭蕉',
    category: 'japanese',
    recommendedDirection: 'vertical',
    content:
      '古池や蛙飛びこむ水の音。閑さや岩にしみ入る蝉の声。五月雨を集めて早し最上川。',
  },

  // 基礎練字
  {
    id: 'yongzi',
    title: '永字八法',
    author: '基礎筆法',
    category: 'practice',
    recommendedDirection: 'horizontal',
    content: '永永永永永側勒努趯策掠啄磔',
  },
  {
    id: 'common-strokes',
    title: '常用結構練字',
    author: '硬筆與毛筆基礎',
    category: 'practice',
    recommendedDirection: 'horizontal',
    content: '一二三上下左右大小山水風雲花鳥春秋冬夏心靜自然清',
  },
];
