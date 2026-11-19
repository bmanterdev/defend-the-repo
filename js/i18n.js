// UI strings (EN/JA). Game-data names live in config.js as { en, ja } objects.
const STRINGS = {
  en: {
    tagline: 'Hold the line between the Internet and main.',
    credits: 'Credits', wave: 'Wave', mainHp: 'main HP',
    arsenal: 'Security arsenal', incoming: 'Incoming', nextWave: 'Next wave',
    startWave: 'Start wave', waveRunning: 'Wave in progress…', allWavesDone: 'All waves sent',
    speed: 'Speed', mute: 'Sound', lang: '日本語',
    upgrade: 'Upgrade', sell: 'Sell', maxLevel: 'Max level', level: 'Lv',
    damage: 'Damage', range: 'Range', rate: 'Rate', slow: 'Slow', heal: 'Repair', perSec: '/s',
    armorStrip: 'Armor strip', stun: 'Block', pierce: 'Pierces', pause: 'Paused',
    githubFeature: 'GitHub feature', cost: 'Cost',
    hintIdle: 'Pick a tower (1–{n}), then click a tile beside the path. Space = start wave · F = speed · P = pause.',
    hintPlacing: 'Click a free tile to deploy {name}. Right-click / Esc to cancel. Shift-click to place several.',
    hintSelected: 'U = upgrade, S = sell, Esc = deselect.',
    noCredits: 'Not enough credits', blocked: 'Cannot build there',
    introTitle: 'Defend the Repo',
    introBody: 'Threats pour in from the Internet and march on your <b>main</b> branch. Deploy GitHub security features along the pipeline to stop them. Survive <b>10 waves</b> — including a <b>Zero-day</b>.',
    introTips: ['Secret Scanning shreds fast Leaked Secrets.', 'Dependabot strips the armor of Vulnerable Dependencies.', 'CodeQL beams pierce whole lines of attackers.', 'Branch Protection slows and blocks. Copilot Autofix repairs main.'],
    deploy: 'Deploy defenses',
    winTitle: 'main is secure', winBody: 'All 10 waves repelled. {kills} threats neutralized, main HP {hp}/{max}.',
    loseTitle: 'main compromised', loseBody: 'Breached on wave {wave}. {kills} threats neutralized before the fall.',
    restart: 'Restart',
    waveBanner: 'Wave {n}', cleared: 'Wave cleared  +{bonus}', bossWarning: 'ZERO-DAY DETECTED',
    bossLabel: 'Zero-day exploit', emp: 'EMP',
  },
  ja: {
    tagline: 'インターネットから main ブランチを守り抜け。',
    credits: 'クレジット', wave: 'ウェーブ', mainHp: 'main HP',
    arsenal: 'セキュリティ兵器庫', incoming: '接近中の脅威', nextWave: '次のウェーブ',
    startWave: 'ウェーブ開始', waveRunning: 'ウェーブ進行中…', allWavesDone: '全ウェーブ出撃済み',
    speed: '速度', mute: 'サウンド', lang: 'EN',
    upgrade: '強化', sell: '売却', maxLevel: '最大レベル', level: 'Lv',
    damage: 'ダメージ', range: '射程', rate: '連射', slow: '減速', heal: '修復', perSec: '/秒',
    armorStrip: '装甲剥離', stun: '足止め', pierce: '貫通', pause: '一時停止中',
    githubFeature: 'GitHub の機能', cost: 'コスト',
    hintIdle: 'タワーを選択 (1〜{n}) し、通路脇のマスをクリック。Space = ウェーブ開始・F = 速度・P = 一時停止。',
    hintPlacing: '空きマスをクリックして {name} を配置。右クリック / Esc でキャンセル。Shift で連続配置。',
    hintSelected: 'U = 強化、S = 売却、Esc = 選択解除。',
    noCredits: 'クレジット不足', blocked: 'そこには配置できません',
    introTitle: 'Defend the Repo',
    introBody: 'インターネットから押し寄せる脅威が <b>main</b> ブランチを狙っています。GitHub のセキュリティ機能をパイプライン沿いに配置して阻止しましょう。<b>ゼロデイ</b>を含む <b>10 ウェーブ</b>を耐え抜け。',
    introTips: ['シークレットスキャンは高速な漏洩シークレットに強い。', 'Dependabot は脆弱な依存関係の装甲を剥がす。', 'CodeQL のビームは直線上の敵をまとめて貫く。', 'ブランチ保護は減速・足止め。Copilot Autofix は main を修復。'],
    deploy: '防衛開始',
    winTitle: 'main は守られた', winBody: '全10ウェーブを撃退。脅威 {kills} 件を無力化、main HP {hp}/{max}。',
    loseTitle: 'main が侵害された', loseBody: 'ウェーブ {wave} で突破されました。陥落までに脅威 {kills} 件を無力化。',
    restart: 'リスタート',
    waveBanner: 'ウェーブ {n}', cleared: 'ウェーブ突破  +{bonus}', bossWarning: 'ゼロデイ検知',
    bossLabel: 'ゼロデイ・エクスプロイト', emp: 'EMP',
  },
};

let lang = (typeof localStorage !== 'undefined' && localStorage.getItem('dtr-lang')) || 'en';
const listeners = [];

export const getLang = () => lang;

export function setLang(next) {
  lang = next;
  try { localStorage.setItem('dtr-lang', next); } catch { /* private mode */ }
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  listeners.forEach((fn) => fn(next));
}

export const onLangChange = (fn) => listeners.push(fn);

export function t(keyName, vars = {}) {
  const s = STRINGS[lang][keyName] ?? STRINGS.en[keyName] ?? keyName;
  return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : s;
}

// Localise a { en, ja } object from config.js.
export const loc = (obj) => (obj ? obj[lang] ?? obj.en : '');
