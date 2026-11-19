// Shared, local-only game data. Distances are tiles; simulation time is seconds.
const text = (en, ja) => ({ en, ja });
export const GRID = { cols: 24, rows: 14, tile: 48 };
export const ECONOMY = { baseHp: 20, sellRefund: 0.7, delivery: 28, remediation: 5 };

export const TOWERS = {
  pushProtection: {
    name: text('Push Protection', 'プッシュ保護'), icon: '⬡', color: '#3dffa2',
    cost: 55, socket: 'push', hotkey: '1',
    role: text('Intercept secret smugglers before they enter the repo.', 'リポジトリに入る前にシークレットを阻止。'),
    feature: text('Blocks pushes containing recognised secrets. Remove the credential and retry; not every secret is detectable.', '認識したシークレットを含む push をブロック。認証情報を除去して再試行します。すべてを検出できるわけではありません。'),
  },
  secretScanning: {
    name: text('Secret Scanning', 'シークレットスキャン'), icon: 'S', color: '#58e6b2',
    cost: 50, zones: ['repo'], hotkey: '2', range: 4,
    role: text('Reveal exposed keys. Rotate them to stop the raiders.', '漏洩したキーを発見。ローテーションで悪用を阻止。'),
    feature: text('Finds exposed credentials in repository history. Detection or deleting code does not revoke a key; credential response is a separate action.', '履歴内の漏洩した認証情報を検出。コード削除だけでは無効になりません。別途ローテーションや失効が必要です。'),
  },
  codeql: {
    name: text('CodeQL', 'CodeQL'), icon: 'Q', color: '#ff5adc',
    cost: 70, zones: ['repo'], hotkey: '3', range: 4,
    role: text('Mark source flaws for the merge gate and repair drones.', 'ソースの欠陥を検出しゲートと修復ドローンへ。'),
    feature: text('Analyses supported source code and reports findings. A required check or ruleset enforces the result; this is not runtime protection.', '対応言語のコードを解析。必須チェックやルールセットが結果を適用します。実行時の防御ではありません。'),
  },
  autofix: {
    name: text('Copilot Autofix', 'Copilot Autofix'), icon: '+', color: '#5ef1ff',
    cost: 65, zones: ['repo'], hotkey: '4', range: 4,
    role: text('Patch marked flaws, then send them through review again.', '検出済みの欠陥に修正案。適用後は再レビュー。'),
    feature: text('Suggests patches for eligible CodeQL findings. Review and tests still matter; some findings need manual rework. Never heals production directly.', '対象の CodeQL 検出に修正案を提示。レビューとテストが必要で、手動修正もあります。本番を直接回復しません。'),
  },
  rulesets: {
    name: text('Rulesets', 'ルールセット'), icon: 'R', color: '#ffbd55',
    cost: 65, socket: 'merge', hotkey: '5',
    role: text('Hold missing or failing checks. Deny direct-to-main raids.', '未完了・失敗したチェックを保留。直接 push を阻止。'),
    feature: text('Requires pull requests, review and configured checks before merging. It enforces evidence; it does not discover flaws itself.', 'PR、レビュー、設定したチェックをマージ前に要求。検出そのものは他のツールが担当します。'),
  },
  dependencyReview: {
    name: text('Dependency Review', '依存関係レビュー'), icon: 'D', color: '#a797ff',
    cost: 55, zones: ['repo'], hotkey: '6', range: 4,
    role: text('Flag incoming known-vulnerable packages for the merge gate.', '新たな既知の脆弱な依存関係をゲートへ通知。'),
    feature: text('Reviews dependency changes against known advisories. Its action must be a required check to block merging; unknown malware may pass.', '変更した依存関係を既知の情報と照合。マージ阻止には必須チェックが必要。未知のマルウェアは検出できない場合があります。'),
  },
  dependabot: {
    name: text('Dependabot', 'Dependabot'), icon: 'B', color: '#4aa8ff',
    cost: 65, zones: ['repo'], range: 4,
    role: text('Turn new advisories into update PRs for existing releases.', '新しい脆弱性情報から既存の依存関係を更新する PR を作成。'),
    feature: text('Alerts on known vulnerable dependencies and opens supported security updates. Updates still pass review, build and deployment; no safe update may exist.', '既知の脆弱性を通知し対応する更新 PR を作成。レビュー、ビルド、デプロイが必要で、安全な更新がない場合もあります。'),
  },
  leastPrivilege: {
    name: text('Least Privilege', '最小権限'), icon: 'L', color: '#ff9561',
    cost: 60, zones: ['build'], range: 4,
    role: text('Contain runner hijackers by removing unnecessary powers.', '不要な権限を減らしランナー侵害の影響を封じ込め。'),
    feature: text('Minimal token permissions and separation of untrusted jobs limit workflow blast radius. They do not sanitise arbitrary code.', '最小限のトークン権限と非信頼ジョブの分離で影響を制限。任意のコードを無害化するものではありません。'),
  },
  pinnedActions: {
    name: text('Pinned Actions', 'アクションの固定'), icon: 'P', color: '#e7ca70',
    cost: 45, zones: ['build'], range: 4,
    role: text('Lock action revisions against mutable-tag ambushes.', 'アクションを固定しタグ差し替えを阻止。'),
    feature: text('Pin third-party actions to reviewed full commit SHAs. A fixed revision can still contain vulnerabilities.', '確認済みの完全なコミット SHA に固定。固定したコード自体に脆弱性がない保証ではありません。'),
  },
  attestations: {
    name: text('Artifact Attestations', '成果物の証明'), icon: 'A', color: '#b7eb8c',
    cost: 60, zones: ['build'], range: 4,
    role: text('Seal builds with their exact source and artifact identity.', 'ソースと成果物の識別情報をビルドに付与。'),
    feature: text('Generates provenance bound to an artifact digest. A consumer must verify it; an attested artifact can still be vulnerable.', '成果物のダイジェストに由来の情報を結び付けます。利用側の検証が必要で、脆弱性がない保証ではありません。'),
  },
  verification: {
    name: text('Provenance Verification', '由来の検証'), icon: 'V', color: '#c4f49e',
    cost: 45, socket: 'verify',
    role: text('Reject artifacts with missing or unexpected build identity.', '証明がない・期待と異なる成果物を拒否。'),
    feature: text('Checks digest and trusted source/workflow identity at consumption. Merely generating an attestation does not enforce policy.', '利用時にダイジェストと信頼するソース・ワークフローを検証。証明の生成だけではポリシーは適用されません。'),
  },
  oidc: {
    name: text('OIDC', 'OIDC'), icon: 'O', color: '#64cfff',
    cost: 55, zones: ['deploy'], range: 4,
    role: text('Replace stored cloud keys with scoped, short-lived access.', '保存したクラウドキーを短期・限定アクセスに置換。'),
    feature: text('Cloud trust validates workflow identity before issuing short-lived access. Trust and permissions must be restrictive; an authorised unsafe job is still unsafe.', 'クラウドの信頼設定がワークフローを検証して短期アクセスを発行。信頼と権限の制限が重要で、認可済みの危険なジョブは安全になりません。'),
  },
  environments: {
    name: text('Environments', '環境の保護'), icon: 'E', color: '#6fddff',
    cost: 55, socket: 'deploy', hotkey: '7',
    role: text('Require an approved release ref and deployment review.', '承認済みのリリース参照とデプロイレビューを要求。'),
    feature: text('Environment rules restrict deployment refs and require approval. Staging health checks are separate workflow tests, not automatic environment scanning.', '環境ルールで参照と承認を要求。ステージングの正常性チェックは別途実行するテストです。'),
  },
};

export const THREATS = {
  secret: { name: text('Secret Smuggler', 'シークレット密輸者'), color: '#ff527a', damage: 4 },
  flaw: { name: text('Injection Crawler', 'インジェクション'), color: '#fc63d9', damage: 4 },
  dependency: { name: text('CVE Hauler', 'CVE 輸送車'), color: '#ffab53', damage: 4 },
  direct: { name: text('Rogue Merger', '不正マージ'), color: '#ffd465', damage: 5 },
  runner: { name: text('Runner Hijacker', 'ランナー侵害'), color: '#ff7b55', damage: 5 },
  mutable: { name: text('Tag Ambush', 'タグ差し替え'), color: '#ffcf83', damage: 4 },
  impostor: { name: text('Artifact Impostor', '偽装成果物'), color: '#b791ff', damage: 5 },
  cloud: { name: text('Credential Raider', '認証情報窃盗'), color: '#77a1ff', damage: 5 },
  unapproved: { name: text('Unapproved Release', '未承認リリース'), color: '#ff6d9c', damage: 4 },
};

export const ZONES = [
  { id: 'repo', name: text('SOURCE / REVIEW', 'ソース / レビュー'), x: 1, y: 0, w: 17, h: 5, color: '#b48aff' },
  { id: 'build', name: text('BUILD / SUPPLY CHAIN', 'ビルド / サプライチェーン'), x: 17, y: 5, w: 7, h: 8, color: '#ffb75e' },
  { id: 'deploy', name: text('DELIVERY / TRUST', 'デリバリー / 信頼'), x: 1, y: 8, w: 16, h: 6, color: '#5ef1ff' },
];
