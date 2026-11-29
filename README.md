# p-portal

小さなWebアプリをまとめて配信するためのポータルサイトです。各アプリをサブフォルダに配置し、標準のHTML・CSS・JavaScriptで構成します。ビルド工程やパッケージマネージャーは必要ありません。

## ディレクトリ構成

- `src/index.html`: アプリへのリンクをまとめたポータル
- `src/portal.css`: ポータル専用のスタイル
- `src/<アプリ名>/`: アプリごとのページ、CSS、JavaScript、アイコン、manifestなど
- `src/common/`: 全アプリで共有するES module、CSS、アイコン、OPFS操作など
- `src/sw.js`: 各アプリのスコープで登録する共通Service Worker

各アプリは個別のPWAとして扱い、アプリのフォルダに`manifest.webmanifest`を配置します。Service Workerの実装と登録処理は共通で、キャッシュはアプリごとに分かれます。Service Workerのファイルは`src/sw.js`だけに配置します。`src/index.html`はアプリ一覧で、PWAとしては扱いません。

OPFSはオリジン単位で共有されます。各アプリは共通の`src/common/opfs-storage.js`を使い、アプリ固有のファイル名でデータを保存します。データ形式や検証処理はアプリごとに管理します。

## 起動方法

ビルド工程やパッケージマネージャーを使わない静的サイトです。`src/`をHTTPSまたは`localhost`で配信してください。`file://`で直接開いた場合、Service WorkerやOPFSなどの機能は利用できません。

## 開発環境

開発にはVS Codeを使います。各アプリの`jsconfig.json`で`checkJs`と`strict`を有効にし、JSDocの型定義に基づいてJavaScriptの型・参照エラーをチェックします。アプリのJavaScriptをVS Codeで開くと診断が表示されます。型チェック用のビルド工程や依存パッケージは不要です。

OPFSを使うアプリの動作確認には、VS CodeのLive Server拡張機能を使って`src/`を`localhost`で配信する方法を推奨します。`file://`で直接開くとOPFSやService Workerを利用できません。

## デプロイ

GitHub Pagesなどの静的ホスティングで配信できます。Netlifyではルートの`netlify.toml`で`src/`を公開ディレクトリに指定しています。サイト名はNetlifyの管理画面で設定します。アプリ内のREADMEはGitHub上で管理しつつ、`src/_redirects`のルールでサイトからの直接アクセスを404にします。

## PWAとオフライン利用

対応ブラウザーでは、各アプリをブラウザーのメニューからホーム画面やアプリとして追加できます。アプリごとのmanifestが起動ページとスコープを定義し、共通Service Workerがアプリの画面と事前キャッシュ対象を管理します。初回にオンラインで開くと、事前キャッシュ対象の画面やファイルが保存されます。オンラインで取得したページや対象の静的ファイルもキャッシュされ、その後はオフラインでも利用できます。新しい版を配信した後は、オンラインで再読み込みするとキャッシュが更新されます。

## データ保存

OPFSはオリジン単位のブラウザーストレージで、同じオリジンのアプリ間で共有されます。データは端末のブラウザー内に保存され、サーバーや別端末とは自動同期されません。ブラウザーのサイトデータを消去すると、保存したデータが失われる可能性があります。

## アプリの追加

1. `src/`の下にアプリ用サブフォルダを作り、アプリの`index.html`と個別の`manifest.webmanifest`などを配置します。
2. ページから共通の`src/common/register-service-worker.js`を読み込み、manifestのスコープでService Workerを登録します。
3. `src/index.html`にアプリへのリンクを追加します。
4. アプリ間で共有するES module、CSS、アイコン、OPFS操作は`src/common/`に置きます。アプリ固有のファイルは各アプリのサブフォルダに置きます。OPFSを使う場合は共通モジュールを利用し、アプリごとに異なるファイル名で保存します。
5. `src/sw.js`の`PRECACHE_URLS_BY_APP`にアプリ名と事前キャッシュ対象のファイルを追加します。

アプリの画面、データ形式、バックアップなどの詳細は、各アプリのREADMEを参照してください。
