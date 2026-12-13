# 認証 (Better Auth + Connect with Hazy)

`apps/api` は **Better Auth** (`1.7.30`) による GitHub OAuth / Bearer セッション、および **Connect with Hazy**（PKCE で発行する `hz_…` パーソナルアクセストークン）を受け取る。

```
Authorization: Bearer <better-auth-session-token | hz_...>
```

トークンが無い / 失効していると `401 { "error": { "code": "unauthorized" } }`。

## Flutter / ネイティブクライアントでのサインイン

1. **推奨: Connect with Hazy (OAuth2 + PKCE 風フロー)**:
   - `https://hz.nknighta.me/connector/add` に `client_name`, `redirect_uri`, `code_challenge`, `state` を付けてブラウザで開く
   - ユーザーが承認するとリダイレクト先に `code` が返る
   - `POST https://api.hz.nknighta.me/v1/connect/token` で `code` + `code_verifier` を交換し、`hz_…` トークンを取得してセキュアストレージへ保存する
2. **Better Auth Bearer トークン**:
   - `apps/api` は Better Auth の `bearer()` プラグインを有効化しているため、`Authorization: Bearer <session-token>` でのアクセスにも対応している。
