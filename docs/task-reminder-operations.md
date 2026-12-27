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

### Scheduler起動契約

- 定義：`bootstrap/app.php` で `tasks:send-reminders` を毎時・Asia/Tokyoに登録しています。これは「定義」であり、実際に起動するには入口が必要です。
- 本番の入口（参考例・未登録）：OSのcronから毎分 `php artisan schedule:run` を実行するのがLaravel標準の方式です。

    ```cron
    * * * * * cd /path/to/project && php artisan schedule:run >> /dev/null 2>&1
    ```

    `/path/to/project` はプレースホルダーです。単一Schedulerインスタンスを初期前提とし、`schedule:work`（常駐版）は開発用途との違いを確認したうえで選んでください。

- 重複実行対策：Scheduler自体の多重起動を防ぐ仕組み（`withoutOverlapping`等）は追加していません。代わりにClaimの原子性により、同一Taskへの二重Queue登録は防がれます。ただしSchedulerプロセス自体の無駄な起動は防げません。

### Worker運用契約

| 項目       | 開発用（Repository Verified）                                            | 本番候補（Proposed / Not Verified）                                                       |
| ---------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| コマンド   | `queue:listen --queue=push-notifications,default --tries=3 --timeout=60` | `queue:work database --queue=push-notifications,default --tries=3 --timeout=60 --sleep=3` |
| 監視キュー | `push-notifications,default`（優先順位順）                               | 同左                                                                                      |
| 常駐方式   | `composer run dev` の子プロセス                                          | process manager（Supervisor/systemd等・未決定）                                           |
| コード反映 | ジョブ毎に新規プロセスで実行されるため自動反映                           | `queue:restart` で再読み込み（実環境依存）                                                |
| 検証状況   | テストで確認済み                                                         | 未実行（Environment Required）                                                            |

設定関係は HTTP timeout（30秒）< Worker timeout（60秒）< `retry_after`（90秒）の順を維持してください。この不等式だけでは実環境の全障害復旧は保証されません。

### VAPID未設定時の挙動

- 必要な値：公開鍵（復号後65バイト）・秘密鍵（同32バイト）。件名（subject）は未設定時 `url('/')` が補われます。
- 未設定時の例外：チャンネル解決時（`WebPush`生成時）に `ErrorException`（`[VAPID] You must provide a public key.`）が発生します。HTTP送信には到達しません。
- database queue時：ジョブ内で例外となり、Retry（最大3回）→ `failed_jobs` へ記録され、`failed()` がClaimを解除します。次回スイープで再claimされるため、鍵を設定すれば期限内であれば自動的に回復します。
- sync接続時：dispatch中に例外が伝播し、トランザクションがロールバックされてClaimも残りません。
- Scheduler側のClaim＋Queue INSERT自体はVAPID未設定でも成功します（失敗はワーカー側に現れます）。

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

## 監視・障害対応表

| 障害                         | 検知手段                                                                                                               | 現行挙動                                             | 一次対応候補                           | 検証状況           |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------- | ------------------ |
| Scheduler停止                | `schedule:list`での登録確認、コマンド実行ログの欠落                                                                    | 実行されない                                         | cron入口の登録・復旧                   | Not Configured     |
| Worker停止                   | `jobs`滞留の確認、プロセス確認                                                                                         | ジョブ・Claimが保持される                            | Worker常駐の復旧                       | Not Configured     |
| Queue滞留                    | `queue:monitor database:push-notifications,database:default`（上限超過でイベント発火。リスナーがなければ読み取りのみ） | 順次処理される                                       | Worker稼働と監視キューの確認           | Partially Verified |
| failed_jobs増加              | `queue:failed`                                                                                                         | 最終失敗が記録される                                 | exception確認後に再試行可否を判断      | Test Verified      |
| Push一時障害（429/5xx/通信） | チャンネルのwarningログ                                                                                                | Retry→最終失敗時はClaim解除され次回スイープで再claim | 自動回復。継続時はPushサービス側の確認 | Test Verified      |
| Subscription無効（404/410）  | packageのfailedイベント                                                                                                | 購読が削除され終端処理                               | なし（再登録はユーザー操作）           | Test Verified      |
| VAPID未設定                  | errorログ＋failed_jobsの増加                                                                                           | Retry→失敗→claim解除のサイクル                       | 鍵の設定後に次回スイープで回復         | Test Verified      |
| DB接続障害                   | コマンド/ワーカーのエラーログ                                                                                          | TXはロールバック。COMMIT結果不明時はClaim解除しない  | 接続復旧後に次回スイープが再判定       | Partially Verified |
| Worker timeout               | `reserved_at`の経過と再取得                                                                                            | 90秒後に再ポップされ再検証される                     | timeoutとretry_afterの関係維持         | Partially Verified |

最低限の確認コマンド（いずれも読み取り目的です）：

```bash
php artisan schedule:list
php artisan queue:failed
php artisan queue:monitor database:push-notifications,database:default
```

`failed_jobs` の保持期間は未設定です（自動pruneは登録されていません）。蓄積を監視し、保持方針を決めてください。削除は障害調査完了後に限ります。

## デプロイ前ゲート

### Gate 1：Repository Readiness（リポジトリで確認可能）

- [ ] CI成功（対象コミット）
- [ ] Migration存在と適用順序
- [ ] Queue設定（database・同一DB接続・`after_commit=false`）
- [ ] Scheduler定義（毎時・Asia/Tokyo）
- [ ] Worker設定（監視キュー・tries・timeout・retry_afterの関係）
- [ ] 環境変数項目（`QUEUE_CONNECTION`、`DB_QUEUE_CONNECTION`、VAPID 3項目が `.env.example` にあること）
- [ ] Claim原子性の前提を固定するテストの存在
- [ ] 本書（運用契約）と未検証事項の明記

### Gate 2：Environment Readiness（実環境構築時）

- [ ] デプロイ先・DBエンジン確定
- [ ] PHP/NodeバージョンをCIと同一メジャーで確認
- [ ] `APP_ENV`/`APP_DEBUG`/`APP_KEY`、HTTPS、VAPID 3項目の設定（値は出力しない）
- [ ] DBバックアップとMigration適用手順
- [ ] cron入口（毎分 `schedule:run`、単一インスタンス前提）
- [ ] Worker常駐（`push-notifications`監視）とデプロイ時再起動手順
- [ ] 監視手段（滞留・failed_jobs・認証障害ログ）とfailed_jobs保持方針

### Gate 3：Runtime Verification（構築後に実施）

- [ ] Migration適用（`migrate:status`で確認）
- [ ] `schedule:list`で毎時登録を確認
- [ ] テスト購読1件で実Pushスモーク（配信成功の確認）
- [ ] 一時障害・無効Subscription・Worker再起動の動作確認
- [ ] 実DBでのトランザクション原子性確認（対象DBがSQLite以外の場合は必須）
- [ ] rollback手順の確認

Gate 1を満たしても、Gate 2・3を満たしたことにはなりません。各項目は実環境で確認後に「確認済み」とし、未確認のまま検証済みと記載しないでください。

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
