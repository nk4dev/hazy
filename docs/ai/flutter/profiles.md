# プロファイル（Profiles）

`saved_urls`・`collections`・`ask_threads` はユーザー配下の **プロファイル** 単位で分離・整理できます。

## `X-Hazy-Profile-Id` ヘッダー

すべての認証済み `/v1/**` リクエストで、任意ヘッダー `X-Hazy-Profile-Id: <profile-uuid>` を送信できます。

```
X-Hazy-Profile-Id: 550e8400-e29b-41d4-a716-446655440000
```

- 指定された UUID が呼び出しユーザーの所有するプロファイルに一致する場合、そのプロファイルでデータをスコープします。
- ヘッダー未指定、不正な UUID、または他人のプロファイル ID が渡された場合は、デフォルトの `"private"` プロファイル（存在しない場合は最初のプロファイル、プロファイルが 0 件なら `"private"` を自動作成）にフォールバックします。

---

## GET `/v1/profiles` — プロファイル一覧

呼び出しユーザーの全プロファイルを作成日時昇順で返します（プロファイルが 0 件の場合は `"private"` を自動作成して返します）。

`data`:
```json
{
  "profiles": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "private",
      "createdAt": "2026-12-12T00:00:00.000Z",
      "updatedAt": "2026-12-12T00:00:00.000Z"
    }
  ]
}
```

---

## POST `/v1/profiles` — プロファイル作成

### ボディ
| フィールド | 型 | 制約 |
|---|---|---|
| `name` | `String` | trim 後 1–100 文字 |

### レスポンス
- 成功（`201`）: `{ "data": { "profile": ProfileDTO } }`
- 同名プロファイルが既に存在する場合: `409 conflict`

---

## PATCH `/v1/profiles/:id` — プロファイル名変更

### ボディ
| フィールド | 型 | 制約 |
|---|---|---|
| `name` | `String` | trim 後 1–100 文字 |

### レスポンス
- 成功（`200`）: `{ "data": { "profile": ProfileDTO } }`
- 不正な UUID: `400 validation_error`
- 存在しない / 他人のプロファイル: `404 not_found`
- 変更後の名前が他プロファイルと重複: `409 conflict`

---

## DELETE `/v1/profiles/:id` — プロファイル削除

> プロファイルを削除すると、そのプロファイルを主プロファイルとするデータもカスケード削除される場合があります。

### レスポンス
- 成功（`200`）: `{ "data": { "ok": true } }`
- 最後の 1 件を削除しようとした場合: `400 validation_error`
- 不正な UUID: `400 validation_error`
- 存在しない / 他人のプロファイル: `404 not_found`

---

## 複数プロファイルへの登録・移動

アイテム・コレクション・Ask スレッドは、複数のプロファイルに同時登録したり別プロファイルへ移動したりできます。

- `PATCH /v1/items/:id/profiles`
- `PATCH /v1/collections/:id/profiles`
- `PATCH /v1/ask/threads/:id/profiles`

### ボディ
```json
{
  "profileIds": ["uuid-1", "uuid-2"]
}
```
- `profileIds` は 1 件以上の有効なプロファイル UUID 配列（すべて呼び出しユーザー所有であること）。
- 成功（`200`）: `{ "data": { "id": "<entity-id>", "profileIds": ["uuid-1", "uuid-2"] } }`
- アイテムの主プロファイル変更時に移動先プロファイルへ同一 `normalized_url` が既に存在する場合: `409 conflict`
