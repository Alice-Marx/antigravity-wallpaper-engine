import type { Lang } from './i18n.js';

export interface CompanionController {
  react(event: 'wallpaper' | 'theme' | 'audio' | 'pet' | 'pomodoro-done'): void;
  setLanguage(lang: Lang): void;
}

function getSeasonalGreeting(lang: Lang): string {
  const now = new Date();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const h = now.getHours();

  if (m === 12 && (d === 24 || d === 25)) {
    return lang === 'en'
      ? 'Merry Christmas! Try Aurora or Snow overlay tonight.'
      : lang === 'ja'
        ? 'メリークリスマス！雪エフェクトがぴったりだよ。'
        : '圣诞快乐！今晚试试「星海」或「冬日飘雪」氛围吧 ❄️';
  }
  if (m === 1 && d <= 3) {
    return lang === 'en'
      ? 'Happy New Year! Fresh wallpaper, fresh code.'
      : lang === 'ja'
        ? 'あけましておめでとう！新しい壁紙で気分一新。'
        : '新年快乐！换张新壁纸开启高效一年 ✨';
  }
  if (m === 10 && d === 31) {
    return lang === 'en' ? 'Happy Halloween! Velvet Night fits the vibe.' : '万圣夜快乐！今晚很适合「丝绒夜色」主题 🎃';
  }

  if (h >= 5 && h < 11) {
    return lang === 'en'
      ? 'Good morning! Daylight Porcelain feels crisp right now.'
      : lang === 'ja'
        ? 'おはよう！朝はデイライト磁器テーマが爽やかだよ。'
        : '早安！上午试试「星昼浅瓷」或清透壁纸开启思路 ☀️';
  }
  if (h >= 11 && h < 14) {
    return lang === 'en'
      ? 'Midday break time — hydrate and stretch!'
      : lang === 'ja'
        ? 'お昼休憩だよ、水分補給を忘れずにね！'
        : '午休时间到啦，喝口水伸个懒腰再继续写代码 ☕';
  }
  if (h >= 14 && h < 19) {
    return lang === 'en'
      ? 'Afternoon focus mode — want a 25m Pomodoro?'
      : lang === 'ja'
        ? '午後の集中タイム！25分ポモドーロ始める？'
        : '下午专注时段～要不要开个 25 分钟番茄钟陪你？🍅';
  }
  if (h >= 19 && h < 23) {
    return lang === 'en'
      ? 'Evening glow — Crystal Glass or Velvet Night feels cozy.'
      : lang === 'ja'
        ? '夜のリラックスタイム。クリスタルやベルベットがおすすめ。'
        : '晚上好～切换「晶曜玻璃」或「丝绒夜色」护眼又好看 🌙';
  }
  return lang === 'en'
    ? 'Burning the midnight oil? Dim the chat wallpaper to protect your eyes.'
    : lang === 'ja'
      ? '深夜コーディング中？チャット背景を少し暗めにして目を守ってね。'
      : '夜深了还在肝代码呀！记得把聊天背景调暗护眼哦 🌌';
}

const PET_LINES: Record<Lang, Record<'wallpaper' | 'theme' | 'audio' | 'pet' | 'pomodoro-done', string[]>> = {
  zh: {
    wallpaper: ['换上新壁纸啦，整个工作台都焕然一新 ✨', '这张构图真好看！我帮你守着画面～', '新背景已就位，继续冲代码吧！'],
    theme: ['新主题质感拉满！配色好舒服 💎', '已换上新皮肤，代码高亮也同步刷新啦～', '晶曜还是丝绒？今天的眼光很赞！'],
    audio: ['背景音轨启动啦，戴上耳机更有氛围 🎧', '声音调好咯，沉浸式写代码开始～'],
    pet: ['喵～拍一拍充电成功！⚡', '别光摸我啦，要不要来个 25 分钟专注番茄钟？', '星环能量满格！随时帮你换壁纸换主题 ✦', '呼噜呼噜…今天的代码一定会一次过编译！'],
    'pomodoro-done': ['🍅 番茄钟完成！站起来喝口水休息 5 分钟吧～'],
  },
  tw: {
    wallpaper: ['換上新桌布啦，整個工作台都煥然一新 ✨', '這張構圖真好看！'],
    theme: ['新主題質感拉滿！配色好舒服 💎', '已換上新皮膚～'],
    audio: ['背景音軌啟動啦，戴上耳機更有氛圍 🎧'],
    pet: ['喵～拍一拍充電成功！⚡', '呼嚕呼嚕…今天的程式碼一定一次過！'],
    'pomodoro-done': ['🍅 番茄鐘完成！起來喝口水休息 5 分鐘吧～'],
  },
  en: {
    wallpaper: ['Fresh wallpaper applied — looking sharp! ✨', 'Love this backdrop! Ready to ship code.'],
    theme: ['New theme skin active! Crisp contrast & glass 💎', 'Palette synced and hot-reloaded!'],
    audio: ['Ambient wallpaper audio tuned in 🎧', 'Audio updated — enjoy the vibe!'],
    pet: ['Purr~ Tap boost +10 focus! ⚡', 'Star-ring charged! Want a 25m Pomodoro?', 'May your next build pass on the first try ✦'],
    'pomodoro-done': ['🍅 Pomodoro complete! Take a 5-minute breather.'],
  },
  ja: {
    wallpaper: ['新しい壁紙を適用したよ！すごく綺麗 ✨', '気分転換にぴったりだね！'],
    theme: ['テーマを着替えたよ！見やすくておしゃれ 💎'],
    audio: ['壁紙サウンドを再生中 🎧'],
    pet: ['にゃ〜！なでなでありがとう ⚡', '25分ポモドーロで一緒に集中しよう！✦'],
    'pomodoro-done': ['🍅 ポモドーロ完了！5分休憩しようね～'],
  },
};

function playChime(kind: 'tap' | 'done', muted: boolean): void {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = kind === 'done' ? [523.25, 659.25, 783.99] : [587.33, 880];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.24);
    });
    window.setTimeout(() => void ctx.close(), 600);
  } catch {
    // ignore WebAudio restrictions
  }
}

export function initStarlightCompanion(container: HTMLElement, initialLang: Lang): CompanionController {
  let lang: Lang = initialLang;
  let collapsed = false;
  let sfxMuted = false;
  let pomoSecondsLeft = 0;
  let pomoTimer: number | null = null;
  let bubbleTimer: number | null = null;

  container.innerHTML = `
    <div class="companion-dock" id="comp-dock">
      <div class="companion-bubble" id="comp-bubble"></div>
      <div class="companion-body" id="comp-body">
        <button class="companion-avatar" id="comp-avatar" title="Tap me!">
          <svg viewBox="0 0 80 80" width="52" height="52" aria-hidden="true">
            <defs>
              <linearGradient id="catHalo" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#38BDF8"/>
                <stop offset="50%" stop-color="#A855F7"/>
                <stop offset="100%" stop-color="#F472B6"/>
              </linearGradient>
            </defs>
            <ellipse class="cat-ring" cx="40" cy="44" rx="34" ry="11" fill="none" stroke="url(#catHalo)" stroke-width="2.4" stroke-dasharray="10 6" opacity="0.85"/>
            <path d="M22 35 L18 16 L34 26 Z" fill="#1E293B" stroke="#94A3B8" stroke-width="1.6"/>
            <path d="M58 35 L62 16 L46 26 Z" fill="#1E293B" stroke="#94A3B8" stroke-width="1.6"/>
            <path d="M23 32 L21 21 L30 27 Z" fill="#F472B6" opacity="0.65"/>
            <path d="M57 32 L59 21 L50 27 Z" fill="#F472B6" opacity="0.65"/>
            <ellipse cx="40" cy="46" rx="22" ry="19" fill="#1E293B" stroke="#CBD5E1" stroke-opacity="0.45" stroke-width="1.6"/>
            <g class="cat-eyes">
              <circle cx="32" cy="44" r="3.4" fill="#38BDF8"/>
              <circle cx="48" cy="44" r="3.4" fill="#38BDF8"/>
              <circle cx="33.2" cy="42.8" r="1.2" fill="#FFFFFF"/>
              <circle cx="49.2" cy="42.8" r="1.2" fill="#FFFFFF"/>
            </g>
            <path d="M37 51 Q40 54 43 51" fill="none" stroke="#F8FAFC" stroke-width="1.8" stroke-linecap="round"/>
            <circle cx="26" cy="49" r="2.6" fill="#F472B6" opacity="0.45"/>
            <circle cx="54" cy="49" r="2.6" fill="#F472B6" opacity="0.45"/>
            <circle class="cat-star" cx="40" cy="14" r="3" fill="#FDE047"/>
          </svg>
        </button>
        <div class="companion-controls">
          <div class="companion-title">
            <span>✦ Starlight Pet</span>
            <span id="comp-pomo-clock" class="comp-clock hidden">25:00</span>
          </div>
          <div class="companion-btns">
            <button id="comp-btn-pomo" class="btn btn-secondary btn-sm" title="25m Focus Pomodoro">🍅 25m</button>
            <button id="comp-btn-sfx" class="btn btn-ghost btn-sm" title="Toggle pet sound">🔔</button>
            <button id="comp-btn-min" class="btn btn-ghost btn-sm" title="Collapse">−</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const bubble = container.querySelector('#comp-bubble') as HTMLElement;
  const avatar = container.querySelector('#comp-avatar') as HTMLElement;
  const body = container.querySelector('#comp-body') as HTMLElement;
  const pomoBtn = container.querySelector('#comp-btn-pomo') as HTMLButtonElement;
  const pomoClock = container.querySelector('#comp-pomo-clock') as HTMLElement;
  const sfxBtn = container.querySelector('#comp-btn-sfx') as HTMLButtonElement;
  const minBtn = container.querySelector('#comp-btn-min') as HTMLButtonElement;

  const say = (msg: string, ms = 5200) => {
    bubble.textContent = msg;
    bubble.classList.add('show');
    if (bubbleTimer) window.clearTimeout(bubbleTimer);
    bubbleTimer = window.setTimeout(() => bubble.classList.remove('show'), ms);
  };

  const hop = () => {
    avatar.classList.remove('hop');
    void avatar.offsetWidth;
    avatar.classList.add('hop');
  };

  const stopPomo = () => {
    if (pomoTimer) window.clearInterval(pomoTimer);
    pomoTimer = null;
    pomoSecondsLeft = 0;
    pomoClock.classList.add('hidden');
    pomoBtn.textContent = '🍅 25m';
  };

  pomoBtn.addEventListener('click', () => {
    if (pomoTimer) {
      stopPomo();
      say(lang === 'en' ? 'Pomodoro stopped.' : '番茄钟已停止。', 2600);
      return;
    }
    pomoSecondsLeft = 25 * 60;
    pomoClock.classList.remove('hidden');
    pomoClock.textContent = '25:00';
    pomoBtn.textContent = '⏹';
    hop();
    playChime('tap', sfxMuted);
    say(lang === 'en' ? '25m focus session started! I will keep watch.' : '25 分钟专注模式开始！我安静陪你写代码 🍅', 4000);

    pomoTimer = window.setInterval(() => {
      pomoSecondsLeft--;
      if (pomoSecondsLeft <= 0) {
        stopPomo();
        hop();
        playChime('done', sfxMuted);
        say(PET_LINES[lang]['pomodoro-done'][0], 8000);
        return;
      }
      const m = Math.floor(pomoSecondsLeft / 60);
      const s = pomoSecondsLeft % 60;
      pomoClock.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }, 1000);
  });

  sfxBtn.addEventListener('click', () => {
    sfxMuted = !sfxMuted;
    sfxBtn.textContent = sfxMuted ? '🔕' : '🔔';
  });

  minBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    body.classList.toggle('collapsed', collapsed);
    minBtn.textContent = collapsed ? '+' : '−';
  });

  avatar.addEventListener('click', () => {
    if (collapsed) {
      collapsed = false;
      body.classList.remove('collapsed');
      minBtn.textContent = '−';
    }
    hop();
    playChime('tap', sfxMuted);
    const pool = PET_LINES[lang].pet;
    say(pool[Math.floor(Math.random() * pool.length)]);
  });

  // Initial seasonal greeting
  window.setTimeout(() => say(getSeasonalGreeting(lang), 6500), 600);

  return {
    react(event) {
      hop();
      const pool = PET_LINES[lang][event] ?? PET_LINES.en[event];
      say(pool[Math.floor(Math.random() * pool.length)]);
    },
    setLanguage(nextLang) {
      lang = nextLang;
    },
  };
}
