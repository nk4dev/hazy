# エクスポート（Gemini-Ready Export）

保存したアイテムやコレクションを、Gemini Web・NotebookLM・Google Drive 等へそのまま渡せる構造化 Markdown または JSON 形式で書き出します。

他のエンドポイントとは異なり、成功時は `{ "data": ... }` 封筒ではなく **生の Markdown テキストまたは JSON テキスト** と `Content-Disposition: attachment; ...` ヘッダーを返します（失敗時は通常の `{ "error": ... }` 封筒）。

## 共通クエリパラメータ

| パラメータ | 値 | デフォルト | 説明 |
|---|---|---|---|
| `format` | `md` \| `json` | `md` | `md`: YAML フロントマター付きの構造化 Markdown / `json`: ロスレス JSON |
| `includeContent` | `true` \| `false` | `true` | `false` にすると `extractedText` 本文を省略し、軽量化します |
| `includeNotes` | `true` \| `false` | `true` | `relatedNoteId` に紐づくノートを Markdown 変換して含めるか |

---

## GET `/v1/export/items/:id`

指定した 1 件のアイテムを書き出します。所有しない / 別プロファイル / 存在しない場合は `404 not_found`、不正 UUID は `400 validation_error`。

## GET `/v1/export/items?ids=uuid1,uuid2,...`

カンマ区切りで指定した複数アイテム（1〜100 件）を一括書き出しします。
- `ids` が未指定、空、100 件超過、または不正 UUID を含む場合は `400 validation_error`。
- 一致するアイテムが 0 件の場合は `404 not_found`。

## GET `/v1/export/collections/:id`

指定したコレクションの基本情報・`summary`・所属アイテム一式を書き出します。
