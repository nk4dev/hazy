# 現在の移行・更新状況 (`feat/hazy-v2`)

最終更新日: 2026-12-13

## 1. 概要

- **作業ブランチ**: `feat/hazy-v2`
- **最新コミット**: `81d0771`（`origin/feat/hazy-v2` へプッシュ済み）
- **オープン中の Issue**: `#30`, `#31`, `#32`（いずれも Better Auth + GitHub SSO 移行関連）

---

## 2. Better Auth + GitHub SSO 移行状況

### 完了済み（コード実装・プッシュ済み / Issue クローズ待ち）

- **#30 — DB スキーマ・マイグレーション (`packages/db`)** — コミット `81d0771`
  - `packages/db/src/schema.ts` に Better Auth 用テーブル（`session`, `account`, `verification`）およびリレーションを追加。
  - `users.email_verified`（`boolean NOT NULL DEFAULT false`）を追加し、`users.clerk_id` を移行期間用に nullable 化。
  - Drizzle マイグレーション `packages/db/migrations/0011_better_auth.sql` およびスナップショット・ジャーナルを生成（`drizzle-kit check` 通過）。
  - `packages/db/CLAUDE.md` を更新。
- **#31 — Better Auth サーバーマウント (`apps/api`)** — コミット `81d0771`
  - `better-auth` (`1.7.30`) を導入し、`apps/api/src/lib/auth/better-auth.ts` を実装（Drizzle アダプタ、GitHub OAuth、`accountLinking`、`bearer()` プラグイン、`.hz.nknighta.me` 向け `crossSubDomainCookies`、新規ユーザー作成時の `userPreferences`・`"private"` プロファイル自動作成フック）。
  - `apps/api/src/app.ts` に `/api/auth/*` をマウントし、信頼オリジン（`hz.nknighta.me`, `note.hz.nknighta.me`, `localhost:3000/3100/3200` 等）向けに CORS `credentials: true` を設定。
  - `apps/api/src/middleware/auth.ts` を更新し、`hz_…` 連携トークン → Better Auth セッション（Cookie / Bearer）→ Clerk JWT（移行期間中のフォールバック）の順で認証を解決するよう実装。
  - `apps/api/src/routes/connect.ts` で Better Auth ファーストパーティセッションからも連携アプリ管理ができるよう更新。
  - `apps/api/.dev.vars.example` と `apps/api/wrangler.jsonc` に環境変数設定を追記。

### 未着手（Open Issue）

- **#32 — `@repo/api-client` の `@clerk/nextjs` 依存削除と Better Auth セッション対応 (`packages/api-client`)**
  - `createHazyClient` / `useHazyClient` から `@clerk/nextjs` 依存を除外し、`credentials: "include"`（Cookie SSO）と任意の Bearer トークンに対応させる。
  - **注意**: `apps/hazy` のログイン画面が Clerk のままの状態で `useHazyClient()` から Clerk トークン取得を外すと API 呼び出しが `401` になるため、`apps/hazy` 側の移行と合わせるか互換層を維持して進める必要があります。

### 後続フェーズ（未 Issue 化）

1. **`apps/hazy` の認証移行**: `@clerk/nextjs` を削除し、Better Auth クライアントによる GitHub ログイン画面・サーバー側セッション検証（`(app)/layout.tsx`, `connector/add`）・アカウントダイアログを移行。
2. **`apps/hazy-note` の認証移行**: `middleware.ts`, `lib/db/current-user.ts`, `sign-in`, `sidebar` 等および `e2e/auth.setup.ts` を Better Auth GitHub SSO へ移行。
3. **Clerk 廃止とドキュメント同期**: 既存ユーザーのアカウントリンク確認後、Clerk Webhook（`/v1/webhooks/clerk`）・Clerk 依存パッケージ・環境変数を削除し、`CLAUDE.md` / `docs/ai/flutter/auth.md` を同期。

---

## 3. 本ブランチで完了・クローズ済みの Issue (`#18`〜`#29`)

| Issue | 内容 | コミット |
|---|---|---|
| **#18** | マルチプロフィール割り当て・移動（`saved_url_profiles` / `collection_profiles` / `ask_thread_profiles`、`PATCH .../:id/profiles`、`ProfileSelectorButton` UI） | `a934b6e` |
| **#19** | 個別アイテムのサムネイル URL（`ogImageUrl`）および複数行要約（`summary`）のインライン編集 | `a934b6e` |
| **#20** | URL メタデータ・画像取得における SSRF 対策（`url-safety.ts`、手動リダイレクト検証、`hazy-note` `extract.ts`＋ユニットテスト） | `a934b6e` |
| **#21** | `0009_profiles.sql` および `0010_multi_profile_links.sql` の Drizzle ジャーナル・スナップショット登録 | `de19fd9` |
| **#22** | `apps/api` 全ルートの UUID パラメータ検証（`parseUuidParam`）、カーソルページングのスコープ修正、`POST /:id/refetch` のプロフィール条件補完 | `8730e95` |
| **#23** | マルチプロフィール API・`X-Hazy-Profile-Id` のドキュメント同期（`CLAUDE.md`, `apps/api/CLAUDE.md`, `docs/ai/flutter/profiles.md` 等） | `94272e9` |
| **#24** | Gemini 向け Markdown / JSON エクスポート API（`GET /v1/export/items`, `/v1/export/items/:id`, `/v1/export/collections/:id`） | `f732c78` |
| **#25** | `@repo/api-client` への `export.{item,items,collection}` メソッド・DTO 追加 | `b49c01e` |
| **#26** | `apps/hazy-note` のアイテム・プロジェクト向け Gemini エクスポート（`/api/export/gemini`, `GeminiExportActions` UI, ユニットテスト） | `0a422d0` |
| **#27** | `apps/api` の Vitest 導入およびエクスポートユニットテスト・ルートテスト追加（`format-export.test.ts`, `export.test.ts`） | `d9f4007` |
| **#28** | `apps/hazy` のアイテム詳細・コレクション詳細画面への `ExportMenuButton` 追加 | `22a2211` |
| **#29** | `apps/hazy` の `LibraryView` への複数選択モード・一括 Gemini エクスポートバー追加 | `a068fe7` |

---

## 4. 本番／開発環境への適用が必要な手動作業（チェックリスト）

- [ ] **DB マイグレーション適用**: 未適用の環境（ローカル DB / 本番 Neon DB）へ `packages/db/migrations/` の以下を適用
  - `0009_profiles.sql`（未適用の場合）
  - `0010_multi_profile_links.sql`
  - `0011_better_auth.sql`
- [ ] **GitHub OAuth App 作成**:
  - 本番 Callback URL: `https://api.hz.nknighta.me/api/auth/callback/github`
  - ローカル Callback URL: `http://localhost:8787/api/auth/callback/github`
- [ ] **`apps/api` 環境変数・シークレット設定**（ローカル `.dev.vars` および本番 `wrangler secret put`）:
  - `BETTER_AUTH_SECRET`（32 バイト以上のランダム文字列）
  - `BETTER_AUTH_URL`（本番: `https://api.hz.nknighta.me` / ローカル: `http://localhost:8787`）
  - `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`
  - `COOKIE_DOMAIN`（本番: `.hz.nknighta.me` / ローカル: 未設定）
- [ ] **動作確認後の Issue クローズ**: `#30`, `#31` の動作を確認してクローズ

---

## 5. 最新検証ステータス（コミット `81d0771` 時点）

- `pnpm run check-types`: 全 6 パッケージ通過（`@repo/api-client`, `@repo/db`, `api`, `hazy`, `hazy-dash`, `hazy-note`）
- `pnpm --filter api lint`: 0 エラー・0 警告（Checked 49 files）
- `pnpm --filter api test`: 2 ファイル 8/8 テスト通過
- `pnpm --filter hazy-note test`: 3 ファイル 18/18 テスト通過
- `pnpm --filter hazy-dash test`: 1 ファイル 2/2 テスト通過
