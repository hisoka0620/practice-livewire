# Task Reminder Queue 運用メモ

Task Reminder（期限前Web Push通知）の処理構造、障害時の確認手順、復旧時の注意点をまとめた運用メモです。実装の最終根拠はコードであり、本書はコードと設定の実測値に基づいて記載されています。

## 概要

| コンポーネント                   | 役割                                                                 |
| -------------------------------- | -------------------------------------------------------------------- |
| Scheduler（`bootstrap/app.php`） | `SendTaskReminders`を毎時（Asia/Tokyo）に実行                        |
| `SendTaskReminders`              | 対象Taskの抽出、Claim、Database Queueへの登録                        |
| Database Queue                   | 通知Jobを `push-notifications` キューに保存（`jobs`テーブル）        |
| Worker                           | Jobの取得・実行・Retry・最終失敗時の記録                             |
| `TaskReminderNotification`       | 通知Jobの定義（tries=3、backoff [60, 300]秒）と最終失敗時のClaim解除 |
| `ReliableWebPushChannel`         | 送信前のClaim再検証、Web Push送信、結果分類、部分成功の集計          |

```mermaid
flowchart TD
    S[Scheduler: 毎時 Asia/Tokyo] --> C[SendTaskReminders]
    C -->|ユーザー単位TX: Claim UPDATE + Queue INSERT| Q[Database Queue: push-notifications]
    Q --> W[Worker]
    W --> P[ReliableWebPushChannel]
    P -->|成功 / 部分成功| OK[Job完了]
    P -->|一時失敗のみ| R[Retry: 60秒 / 300秒]
    R -->|最大試行到達| F[failed_jobs へ記録]
    F --> N[failed(): token一致時のみClaim解除]
    N --> C
```

## ClaimとQueue INSERTの原子性

### 前提条件（すべて満たす場合にのみ成立）

- Queue driverが `database`
- QueueのDB接続がTaskと同一接続（`DB_QUEUE_CONNECTION`未設定＝デフォルト接続）
- `after_commit=false`（`config/queue.php` のdatabase接続）
- Notification側で`afterCommit`を有効化していない
- Claim UPDATE・再取得・dispatchが同一DBトランザクション内

コマンドはユーザー単位でトランザクションを開き、例外時はLaravelがロールバックします。catch側ではClaimを明示解除しません（COMMIT結果不明時に確定済みJobと競合するため）。非同期Jobの最終失敗時は `failed()` がtoken一致条件でのみClaimを解除します。

前提条件はデータベースQueueテスト（`tests/Feature/SendTaskRemindersDatabaseQueueTest.php` の設定前提テスト）で固定されています。設定を変更する場合はこのテストの失敗を契機に原子性への影響を再評価してください。

### 保証できること（前提条件の下）

- ClaimとQueue INSERTが同時にコミットされる／同時にロールバックされる
- ユーザー単位で失敗が分離される
- 古いJobの`failed()`が新しいClaimを解除しない
- 送信前にTaskの存在・Claim Token・未完了・期限を再検証し、無効なTaskを除外する

### 保証できないこと

- Push配信・端末表示のexactly-once（Push成功後のWorker停止や再試行では重複があり得ます）
- COMMIT結果不明時のアプリ側での確定判定
- Redis/SQS/syncなど別driverでの同一原子性
- MySQL/PostgreSQLでの実測保証（検証はSQLiteのみ）

## Scheduler / Worker 運用

### 開発環境（確認済み）

`composer run dev` が以下を起動します。

```bash
php artisan queue:listen --queue=push-notifications,default --tries=3 --timeout=60
```

- 監視キューは `push-notifications,default`（優先順位順）。通知は `push-notifications` に投入されます。
- `retry_after=90`秒 > Worker timeout 60秒 > Web Push HTTP timeout 30秒、という関係を維持してください。
- ジョブ側の`tries=3`が優先されるため、CLIの`--tries`は他ジョブ向けの整合として揃えています。

### 本番環境（未確認事項）

本番のScheduler実行基盤（cronによる`schedule:run`）、Workerの常駐方法（Supervisor/systemd等）、デプロイ後の再起動手順はリポジトリ内に定義がなく、**未確認**です。導入する場合は少なくとも次を満たしてください。

- Scheduler入口が毎分起動し、`tasks:send-reminders` が毎時・Asia/Tokyoで実行されること
- Workerが `push-notifications` を監視すること（`default` のみ監視する設定では通知が滞留します）
- デプロイ後にWorkerへ再起動シグナル（`queue:restart`）を送ること（チャンネルやVAPID設定のキャッシュが旧まま残らないようにするため）

### Worker停止時の影響

ジョブは `jobs` テーブルに滞留し、Claimも保持されます。毎時スイープはClaim済みTaskを再投入しないため、Worker復旧までは通知されません（復旧後、期限を過ぎていれば再検証で送信されません）。

デプロイ時は、Workerの再起動に合わせて滞留ジョブの扱いを確認してください。NotificationクラスはClaim Token等のプロパティを持つため、旧形式で投入されたジョブは新しいクラス定義で復元される可能性があります（プロパティは初期値を持ち、旧ペイロードでもエラーにはなりません）。安全のため、デプロイ前に `push-notifications` キューの滞留を確認し、必要に応じて先に処理を終えてから切り替えてください。キュー一括削除による対処は行わないでください。

## 障害調査手順

まず読み取り専用の確認を行い、DBやQueueを変更しないでください。

### ケースA：Reminderが届かない

1. Taskが抽出条件（未完了・期限が24時間窓内・未通知）を満たすか
2. `deadline_notified_at` と `reminder_claim_token` の状態
3. `jobs` に `push-notifications` の行があるか（`queue`列、payloadにtokenが含まれるか）
4. Workerが稼働し、対象キューを監視しているか
5. Jobの `attempts` / `reserved_at` / `available_at`
6. `failed_jobs` に対象があるか（exception、payloadのqueue・taskIds・token）
7. ログの分類（認証・設定障害／一時的／終端的）と購読の有無

### ケースB：QueueにJobが滞留する

- Workerプロセスの状態と監視キュー設定
- Jobの `attempts`、`reserved_at`（90秒以上前の予約は期限切れとして再取得されます）、`available_at`
- Workerのtimeout（60秒）と `retry_after`（90秒）の関係
- ログと `failed_jobs` の増加

ジョブ滞留とClaim残留は別問題です。ジョブが存在するClaimは正常な保持状態です。

### ケースC：Jobが最終失敗した

- `failed_jobs` の exception・queue・failed_at
- payload内のTask IDとClaim Token
- Task側の現在のtoken（一致していれば`failed()`で解除済みのはずです）
- Claimが解除され、次回スイープで再Claimできる状態か（期限内か）

### ケースD：Claimが残っているように見える

`deadline_notified_at` と `reminder_claim_token` だけで異常と断定しないでください。次を区別します。

1. 正常なQueue Jobが存在する（投入済み・未実行）
2. Worker処理中（`reserved_at` が直近）
3. Retry待ち（`available_at` が未来）
4. `failed_jobs` に記録がある（最終失敗。`failed()`で解除済みのはずです）
5. Jobもfailed_jobsも存在しない（送信成功の可能性と区別できません）

正常送信済みのTaskも、成功後にJob行が削除されるため「stamp+tokenあり、Jobなし」に見えます。

## 手動復旧

### Claimの手動解除（管理者判断が必要な操作）

一括リセットや無条件UPDATEは行わないでください。検討できるのは、次を確認できた特定Taskのみです。

- 対象Taskと現在のClaim Tokenを特定できる
- `jobs` にそのTokenを含む行がない
- `failed_jobs` にそのTokenを含む行がない（ある場合は下記「failed_jobsの再試行」を参照）
- Workerが処理中でない、後から古いJobが実行される可能性を評価済みである
- 解除後に再通知されること（重複の可能性を含む）を了解している

確認用SELECTと、Token条件付きUPDATE、事後確認をセットで行います（MySQL記法の例。SQLiteでは時刻式を読み替えてください）。

```sql
-- 事前確認
SELECT id, user_id, deadline, deadline_notified_at, reminder_claim_token
FROM tasks WHERE id = ?;

-- 解除（idと現在のtokenの両方を条件にする）
UPDATE tasks
SET deadline_notified_at = NULL, reminder_claim_token = NULL
WHERE id = ? AND reminder_claim_token = ? AND deadline_notified_at IS NOT NULL;

-- 事後確認
SELECT id, deadline_notified_at, reminder_claim_token FROM tasks WHERE id = ?;
```

成功した可能性を排除できないTaskは解除しないでください。期限編集による解除（画面操作）は、対象がそのTaskに限定され新しい期限が意図されるため、より安全な代替手段です。

### failed_jobsの再試行

`queue:retry` の前に必ず次を確認してください。

- 失敗理由（exception）と分類（401/403は設定障害の可能性）
- `failed()`によりClaimが解除済みか、Taskの現在のTokenとペイロードのTokenの関係
- Taskの期限・完了状態、新しいClaimが取得されていないか

古いTokenのJobは再試行しても送信前再検証で除外されます。そのため、`queue:retry` は原則として復旧手段になりません（新しいClaimは次回スイープが取得します）。一括再試行（`queue:retry all`相当）は行わないでください。

### failed_jobsの保持

保持・prune方針は**未設定**です（定期削除は登録されていません）。蓄積を監視し、必要になったら保持期間を決めてください。削除前に障害調査が完了していることを確認してください。

## ログと監視

- コマンドの完了ログ「Task reminder notification sent」は、**Queueへの投入（dispatch）成功**を示します。Pushの配信完了ではありません。配信結果はワーカー側のチャンネルログ（分類・件数）で確認してください。
- 認証・設定障害（401/403）はerrorレベルで記録されます。継続する場合はVAPID設定を確認してください。
- 監視項目の目安：Schedulerの実行有無、Worker稼働、`push-notifications` の滞留件数、Retryの増加、`failed_jobs` の増加、コマンドのエラーログ。

## 既知の制約・未検証事項

| 項目                                        | 状態                           |
| ------------------------------------------- | ------------------------------ |
| SQLiteでのClaim・Queue原子性                | 実測済み                       |
| SQLiteでの別接続可視性                      | 実測済み                       |
| MySQL / PostgreSQLでの実測                  | 未実施                         |
| 実Pushの成功                                | 未検証（モック境界まで）       |
| Pushのexactly-once                          | 保証しない                     |
| デーモンワーカー固有のtimeout・シグナル挙動 | 未検証                         |
| COMMIT結果不明時の動的再現                  | 未検証                         |
| 物理COMMITの自動テスト（T18）               | 未追加（別接続実験で確認済み） |
| failed_jobsの保持・prune方針                | 未設定                         |
| 本番のScheduler入口・Worker常駐構成         | リポジトリ外で未確認           |
