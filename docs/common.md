# 共通モジュール

`src/common/`には、複数のアプリで使うES module、CSS、Web Componentsを置きます。アプリ固有のデータ形式や画面の処理は各アプリに置き、アプリをまたいで再利用できる機能をここにまとめます。

## モジュール

| ファイル | 役割 |
|---|---|
| `base.css` | アプリ共通のフォント、色、基本レイアウトを定義します。 |
| `ui-utils.js` | DOM要素の取得、エラーメッセージ、数量表示、今日の日付を扱う関数を提供します。 |
| `opfs-storage.js` | OPFSのテキストファイルを読み書きし、同じページ内の書き込みを直列化します。 |
| `register-service-worker.js` | 各アプリのmanifestを読み、共通の`src/sw.js`をアプリのスコープで登録します。 |
| `help-state.js` | ヘルプIDごとの表示状態と購読者を管理します。 |
| `components/help-toggle.js` | `help-id`で指定したヘルプ表示を切り替える`<help-toggle>`を定義します。 |
| `components/help-content.js` | `help-id`で指定した状態を購読し、表示を切り替える`<help-content>`を定義します。 |
| `components/link-button.js` | 外部URLを新しいタブで開く`<link-button>`を定義します。 |
| `components/integer-stepper.js` | 整数の直接入力と増減操作をまとめた`<integer-stepper>`を定義します。 |

## 利用方針

- 複数のアプリで共通して使える処理だけを追加します。
- アプリ固有のデータ形式、入力検証、保存ファイル名は各アプリ側で管理します。
- OPFSを使うアプリは`opfs-storage.js`を利用し、アプリごとに異なるファイル名を指定します。
- `<help-toggle>`と`<help-content>`は同じ`help-id`で連携します。表示状態の変更は`help-visibility-change`イベントでアプリに通知します。
- `<integer-stepper>`は`value`、`min`、`max`、`step`属性を受け取り、確定値の変更を`value-change`イベントと`value`プロパティで通知します。フォーム送信前に`commit()`を呼び出してください。空欄などの不正入力は直前の値に戻り、範囲外の値はmin/max内に補正されます。
- ヘルプ表示は初期状態で表示し、アプリ側で非表示IDだけを保存・復元します。
- 共通モジュールを追加・変更したら、利用する各アプリとService Workerのキャッシュ対象を確認します。
