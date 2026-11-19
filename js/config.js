// ─────────────────────────────────────────────────────────────────────────────
// Defend the Repo — ALL tuning data lives here.
// Adding a tower = add one entry to TOWERS (reuse an existing `kind`).
// Adding an enemy = add one entry to ENEMIES and reference it in WAVES.
// Units: distances/ranges in tiles, speeds in tiles/second, times in seconds.
// ─────────────────────────────────────────────────────────────────────────────

export const GRID = { cols: 20, rows: 12, tile: 48 };

// Waypoints in tile coordinates (col, row). First point is off-screen (the Internet gate),
// last point is the `main` vault.
export const PATH = [
  [-1, 2], [3, 2], [3, 9], [8, 9], [8, 2], [13, 2], [13, 9], [17, 9], [17, 5], [18, 5],
];

export const ECONOMY = {
  startCredits: 300,
  baseHp: 20,
  sellRefund: 0.7,       // fraction of total spent returned when selling
  minDamageRatio: 0.2,   // armor can never reduce a hit below 20% of its damage
};

// kind → behaviour implemented in towers.js:
//   hitscan    instant hit on the lead enemy in range
//   projectile homing shot; `shred` permanently strips armor
//   beam       piercing line that damages every enemy it crosses
//   aura       slows enemies in range, periodic `stun` pulse (blocks)
//   support    heals the base while a wave is running
export const TOWERS = {
  secretScanning: {
    name: { en: 'Secret Scanning', ja: 'シークレットスキャン' },
    feature: {
      en: 'Detects leaked credentials in your code and blocks them at push time with push protection.',
      ja: 'コード内の漏洩した認証情報を検出し、プッシュ保護で push 時点でブロックします。',
    },
    role: { en: 'Instant hit. ×3 damage vs Leaked Secrets.', ja: '即着弾。漏洩シークレットに3倍ダメージ。' },
    kind: 'hitscan', icon: 'key', color: '#3dffa2', hotkey: '1', cost: 55,
    levels: [
      { range: 2.5, rate: 1.6, damage: 9, bonusVs: { leak: 3 } },
      { upgradeCost: 75, range: 2.9, rate: 2.2, damage: 17, bonusVs: { leak: 3 } },
    ],
  },
  dependabot: {
    name: { en: 'Dependabot', ja: 'Dependabot' },
    feature: {
      en: 'Finds vulnerable dependencies and automatically opens pull requests to update them.',
      ja: '脆弱な依存関係を検出し、更新用のプルリクエストを自動で作成します。',
    },
    role: { en: 'Slow homing shot. Strips armor permanently.', ja: '低速の追尾弾。装甲を恒久的に剥がす。' },
    kind: 'projectile', icon: 'bot', color: '#4aa8ff', hotkey: '2', cost: 85,
    levels: [
      { range: 2.7, rate: 0.75, damage: 26, shred: 3, projectileSpeed: 7 },
      { upgradeCost: 95, range: 3.0, rate: 0.95, damage: 48, shred: 5, projectileSpeed: 8 },
    ],
  },
  codeql: {
    name: { en: 'CodeQL', ja: 'CodeQL' },
    feature: {
      en: 'Semantic analysis engine that queries code like data to find vulnerabilities across the codebase.',
      ja: 'コードをデータとしてクエリし、コードベース全体の脆弱性を見つけるセマンティック解析エンジン。',
    },
    role: { en: 'Long range. Piercing beam hits every enemy in line.', ja: '長射程。貫通ビームで直線上の敵すべてに命中。' },
    kind: 'beam', icon: 'beam', color: '#ff4fd8', hotkey: '3', cost: 130,
    levels: [
      { range: 4.3, rate: 0.45, damage: 48, beamWidth: 0.4 },
      { upgradeCost: 140, range: 5.0, rate: 0.6, damage: 85, beamWidth: 0.5 },
    ],
  },
  branchProtection: {
    name: { en: 'Branch Protection', ja: 'ブランチ保護' },
    feature: {
      en: 'Rulesets require reviews and passing checks before anything can merge into main.',
      ja: 'ルールセットでレビューやチェック通過を必須にし、main への無秩序なマージを防ぎます。',
    },
    role: { en: 'Slows enemies in range; review pulse blocks them briefly.', ja: '範囲内の敵を減速。レビューパルスで一時停止。' },
    kind: 'aura', icon: 'shield', color: '#ffb22e', hotkey: '4', cost: 70,
    levels: [
      { range: 1.6, slow: 0.4, pulseEvery: 4, stun: 0.7 },
      { upgradeCost: 80, range: 1.9, slow: 0.55, pulseEvery: 3, stun: 1.0 },
    ],
  },
  autofix: {
    name: { en: 'Copilot Autofix', ja: 'Copilot Autofix' },
    feature: {
      en: 'AI-generated fixes for code scanning alerts, suggested right in the pull request.',
      ja: 'コードスキャンのアラートに対して AI が修正案を生成し、プルリクエスト上で提案します。',
    },
    role: { en: 'Repairs +1 base HP periodically during waves.', ja: 'ウェーブ中、定期的に拠点HPを+1回復。' },
    kind: 'support', icon: 'visor', color: '#5ef1ff', hotkey: '5', cost: 120,
    levels: [
      { heal: 1, healEvery: 13 },
      { upgradeCost: 110, heal: 1, healEvery: 7 },
    ],
  },
};

// radius in tiles. `armor` is flat damage reduction per hit.
export const ENEMIES = {
  leak: {
    name: { en: 'Leaked Secret', ja: '漏洩シークレット' },
    hp: 26, speed: 2.3, armor: 0, reward: 4, damage: 1, radius: 0.17, color: '#ff3d6e', shape: 'diamond',
  },
  vuln: {
    name: { en: 'Vulnerable Dependency', ja: '脆弱な依存関係' },
    hp: 150, speed: 0.75, armor: 6, reward: 11, damage: 2, radius: 0.3, color: '#ff8a1f', shape: 'box',
  },
  trojan: {
    name: { en: 'Supply-chain Trojan', ja: 'サプライチェーン・トロイ' },
    hp: 100, speed: 1.0, armor: 2, reward: 8, damage: 2, radius: 0.27, color: '#ff2a2a', shape: 'hex',
    split: { into: 'minion', count: 3 },
  },
  minion: {
    name: { en: 'Malicious Payload', ja: '悪性ペイロード' },
    hp: 20, speed: 1.7, armor: 0, reward: 2, damage: 1, radius: 0.12, color: '#ff5a5a', shape: 'dot',
  },
  thief: {
    name: { en: 'Token Thief', ja: 'トークン窃盗犯' },
    hp: 62, speed: 1.15, armor: 0, reward: 8, damage: 2, radius: 0.22, color: '#ffe14d', shape: 'tri',
    blink: { every: 3.2, distance: 2.2 },
  },
  zeroday: {
    name: { en: 'Zero-day', ja: 'ゼロデイ' },
    hp: 8000, speed: 0.42, armor: 5, reward: 0, damage: 20, radius: 0.55, color: '#ff1744', shape: 'boss',
    boss: true, noScale: true,
    emp: { every: 7, radius: 2.4, duration: 2.5 }, // disables nearby towers
  },
};

// Each group: { enemy, count, gap (s between spawns), delay (s after wave start) }.
// hpMult scales enemy HP (except `noScale` enemies). bonus = credits for clearing the wave.
export const WAVES = [
  { name: { en: 'Recon', ja: '偵察' }, hpMult: 1.0, bonus: 30,
    groups: [{ enemy: 'leak', count: 10, gap: 0.9 }] },
  { name: { en: 'Credential Stuffing', ja: 'クレデンシャル・スタッフィング' }, hpMult: 1.1, bonus: 35,
    groups: [{ enemy: 'leak', count: 14, gap: 0.6 }, { enemy: 'thief', count: 3, gap: 2, delay: 5 }] },
  { name: { en: 'Outdated Packages', ja: '古いパッケージ' }, hpMult: 1.4, bonus: 40,
    groups: [{ enemy: 'vuln', count: 4, gap: 2.5 }, { enemy: 'leak', count: 10, gap: 0.7, delay: 3 }] },
  { name: { en: 'Supply Chain Attack', ja: 'サプライチェーン攻撃' }, hpMult: 1.7, bonus: 45,
    groups: [{ enemy: 'trojan', count: 5, gap: 2.5 }, { enemy: 'leak', count: 8, gap: 0.6, delay: 6 }] },
  { name: { en: 'Token Heist', ja: 'トークン強奪' }, hpMult: 2.25, bonus: 50,
    groups: [{ enemy: 'thief', count: 10, gap: 1.2 }, { enemy: 'vuln', count: 3, gap: 2.5, delay: 4 }] },
  { name: { en: 'Dependency Hell', ja: '依存地獄' }, hpMult: 2.8, bonus: 55,
    groups: [{ enemy: 'vuln', count: 8, gap: 1.6 }, { enemy: 'trojan', count: 4, gap: 2.5, delay: 5 }] },
  { name: { en: 'Combined Assault', ja: '複合攻撃' }, hpMult: 3.4, bonus: 60,
    groups: [{ enemy: 'leak', count: 20, gap: 0.35 }, { enemy: 'thief', count: 6, gap: 1.4, delay: 3 },
      { enemy: 'trojan', count: 4, gap: 2.2, delay: 8 }] },
  { name: { en: 'Armored Advance', ja: '重装進軍' }, hpMult: 4.1, bonus: 70,
    groups: [{ enemy: 'vuln', count: 12, gap: 1.2 }, { enemy: 'thief', count: 8, gap: 1.2, delay: 6 }] },
  { name: { en: 'Swarm', ja: 'スウォーム' }, hpMult: 4.9, bonus: 80,
    groups: [{ enemy: 'trojan', count: 10, gap: 1.2 }, { enemy: 'leak', count: 25, gap: 0.3, delay: 4 },
      { enemy: 'thief', count: 8, gap: 1, delay: 10 }] },
  { name: { en: 'Zero-day', ja: 'ゼロデイ' }, hpMult: 5.2, bonus: 0,
    groups: [{ enemy: 'vuln', count: 6, gap: 1.5 }, { enemy: 'leak', count: 20, gap: 0.4, delay: 3 },
      { enemy: 'zeroday', count: 1, gap: 0, delay: 8 }, { enemy: 'thief', count: 6, gap: 1.5, delay: 12 }] },
];
