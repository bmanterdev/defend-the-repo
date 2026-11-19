const text = (en, ja) => ({ en, ja });
export const NODES = {
  developer: { x: 1, y: 2, name: text('WORKSTATION', '開発マシン') },
  push: { x: 4, y: 2, name: text('PUSH', 'PUSH'), socket: true },
  branch: { x: 7, y: 2, name: text('BRANCH', 'ブランチ') },
  pr: { x: 11, y: 2, name: text('PULL REQUEST', 'プルリクエスト') },
  merge: { x: 14, y: 2, name: text('MERGE', 'マージ'), socket: true },
  main: { x: 17, y: 2, name: text('main', 'main') },
  build: { x: 21, y: 6, name: text('CI BUILD', 'CI ビルド') },
  artifact: { x: 19, y: 10, name: text('ARTIFACT', '成果物') },
  verify: { x: 15, y: 10, name: text('VERIFY', '検証'), socket: true },
  staging: { x: 11, y: 10, name: text('STAGING', 'ステージング') },
  deploy: { x: 7, y: 10, name: text('DEPLOY', 'デプロイ'), socket: true },
  production: { x: 3, y: 10, name: text('PRODUCTION', '本番') },
  oss: { x: 6, y: 6, name: text('OSS REGISTRY', 'OSS レジストリ') },
  fork: { x: 12, y: 6, name: text('CONTRIBUTOR', '外部の貢献者') },
};

const tail = ['pr', 'merge', 'main', 'build', 'artifact', 'verify', 'staging', 'deploy', 'production'];
export const ROUTES = {
  developer: ['developer', 'push', 'branch', ...tail],
  dependency: ['oss', ...tail],
  fork: ['fork', ...tail],
  direct: ['developer', 'push', 'branch', 'merge', 'main', 'build', 'artifact', 'verify', 'staging', 'deploy', 'production'],
  download: ['oss', 'build', 'artifact', 'verify', 'staging', 'deploy', 'production'],
  impostor: ['artifact', 'verify', 'staging', 'deploy', 'production'],
  unapproved: ['staging', 'deploy', 'production'],
};

// Each mission has finite release opportunities. Attackers never count toward its shipping quota.
const core = ['pushProtection', 'secretScanning', 'environments'];
const review = [...core, 'codeql', 'autofix', 'rulesets', 'dependencyReview'];
const supply = [...review, 'dependabot'];
const factory = [...supply, 'leastPrivilege', 'pinnedActions'];
const platform = [...factory, 'attestations', 'verification', 'oidc'];
const wave = (en, ja, threats, routes = ['developer']) => ({ name: text(en, ja), threats, routes });
export const SCENARIOS = [
  {
    id: 'first-shipment', name: text('First Shipment', '最初の出荷'),
    brief: text('Keep secret smugglers out. Ship 3 clean releases to production.', 'シークレットを阻止し、安全なリリースを3件本番へ。'),
    hint: text('Push Protection intercepts early. Secret Scanning reveals escapes; Rotate keys stops their abuse.', 'プッシュ保護で早期阻止。漏洩はスキャンで検出し「キーを失効」で対応。'),
    arsenal: core, credits: 220, quota: 3,
    waves: [wave('Keys in the cargo', '荷物にキー', ['secret', null, 'secret']), wave('First launch', '初回リリース', [null, 'secret', null])],
  },
  {
    id: 'merge-under-fire', name: text('Merge Under Fire', '攻撃下のマージ'),
    brief: text('Pair scanners, a merge gate and repair drones. Ship 4 clean releases.', 'スキャナー、マージゲート、修復ドローンを組み合わせ、安全なリリースを4件出荷。'),
    hint: text('CodeQL finds; Rulesets holds; Autofix repairs. Reviews and checks run automatically.', 'CodeQL が検出、ルールセットが保留、Autofix が修復。レビューとチェックは自動です。'),
    arsenal: review, credits: 390, quota: 4,
    waves: [wave('Marked for repair', '修復対象', ['flaw', null, 'secret', 'flaw']), wave('The shortcut', '近道', ['direct', 'flaw', null, null])],
  },
  {
    id: 'dependency-storm', name: text('Dependency Storm', '依存関係の嵐'),
    brief: text('Review new packages, then respond when yesterday’s safe release gets an advisory.', '新しいパッケージを確認。過去のリリースに新しい脆弱性情報が出たら対応。'),
    hint: text('Dependency Review flags incoming changes. Dependabot opens update PRs for existing dependency debt.', '依存関係レビューで新規変更を確認。Dependabot は既存の脆弱性への更新 PR を作成。'),
    arsenal: supply, credits: 465, quota: 4, advisory: true,
    waves: [wave('Package convoy', 'パッケージ輸送', ['dependency', null, 'flaw', null], ['dependency', 'developer']), wave('New advisory', '新しい脆弱性情報', ['dependency', 'secret', null, null], ['dependency', 'developer'])],
  },
  {
    id: 'factory-intrusion', name: text('Factory Intrusion', '工場への侵入'),
    brief: text('Contributions and package downloads converge on CI. Contain build privileges.', '外部貢献とパッケージ取得が CI に集中。ビルド権限を制限。'),
    hint: text('Least Privilege contains hijackers. Pin Actions against tag changes. Source scanners cannot stop build attacks.', '最小権限で影響を制限しアクションを固定。ソーススキャンだけではビルド攻撃を防げません。'),
    arsenal: factory, credits: 555, quota: 5,
    waves: [wave('Fork in the road', '分かれ道', ['runner', 'flaw', null, 'mutable'], ['fork', 'developer']), wave('Download ambush', 'ダウンロードの待ち伏せ', ['mutable', null, 'dependency', null, null], ['download', 'developer', 'dependency'])],
  },
  {
    id: 'release-lockdown', name: text('Release Lockdown', 'リリース封鎖'),
    brief: text('Defend artifact identity, cloud access and production approval. Ship 5 releases.', '成果物の識別、クラウドアクセス、本番承認を守り、5件出荷。'),
    hint: text('Generate attestations at build AND verify downstream. OIDC needs cloud trust. Environments enforce release approval.', 'ビルドで証明を生成し利用側で検証。OIDC はクラウドの信頼設定、環境はリリース承認を適用。'),
    arsenal: platform, credits: 720, quota: 5,
    waves: [wave('Identity crisis', '識別情報の危機', ['impostor', null, 'cloud', 'unapproved', null]), wave('Trusted delivery', '信頼するデリバリー', ['flaw', 'cloud', null, 'impostor', null])],
  },
  {
    id: 'system-siege', name: text('System Siege', 'システム包囲戦'),
    brief: text('A multi-route siege. Keep releases flowing and resolve the late advisory.', '複数ルートからの包囲。出荷を継続し新しい脆弱性情報にも対応。'),
    hint: text('There is no universal tower. Repair viable shipments, deny impostors, and protect the delivery chain.', '万能タワーはありません。修復、偽装の拒否、デリバリー全体の保護を組み合わせます。'),
    arsenal: platform, credits: 760, quota: 7, advisory: true,
    waves: [wave('All routes active', '全ルート稼働', ['secret', 'flaw', 'dependency', null, 'runner'], ['developer', 'fork', 'dependency']), wave('Factory pressure', '工場への圧力', ['mutable', 'impostor', null, 'cloud', 'flaw']), { ...wave('The final release', '最後のリリース', ['direct', 'unapproved', 'dependency', 'flaw', null, null]), manual: [3] }],
  },
];

export function scenarioById(id) {
  const scenario = SCENARIOS.find((s) => s.id === id);
  if (!scenario) throw new Error(`Unknown scenario: ${id}`);
  return scenario;
}
