やること
★困ったこと
python3 -m venv venvできない？→venvのインストールしてなかった。
sudo apt install python3-venvで解決。
ディレクトリ構成をツリーで表示。
sudo apt install tree
venv構成を除外できて便利。
tree -I venv


【仮想環境の管理】
python -m venv venv
source venv/bin/activate        # Red Hat Linux の場合
pip install django
pip freeze > requirements.txt   # インストール済みライブラリを記録
cp requirements.txt requirements.txt.bk # ｂｋ作成

ステップ4：Djangoプロジェクトを作成
django-admin startproject config .
ステップ5：dashboardアプリを作成
python manage.py startapp dashboard
ステップ6：必要なフォルダを手動作成
# テンプレートフォルダ
mkdir -p dashboard/templates/dashboard
# 静的ファイルフォルダ
mkdir -p dashboard/static/dashboard/css
mkdir -p dashboard/static/dashboard/js
# データフォルダ
mkdir data
# ログフォルダ
mkdir logs
ステップ7：settings.py の初期設定
INSTALLED_APPSに「'dashboard',    # ← 追加」
# 言語・タイムゾーンを日本に設定
LANGUAGE_CODE = 'ja'
TIME_ZONE = 'Asia/Tokyo'
# 静的ファイルの場所を追加
STATICFILES_DIRS = [BASE_DIR / 'static']
# プロジェクト共通の静的ファイル置き場を用意する。
cd "プロジェクト"
mkdir static
# migration　ユーザー管理用のデータテーブルの作成。ログイン機能など実装の時に便利。
python manage.py migrate
ステップ8：動作確認
python manage.py runserver



・requirements.txtを残しておく
【.envファイルによる設定の分離】
SECRET_KEYやDB接続情報をコードに直書きすると、誰かにコードを見せたときに漏れてしまう。

→この.envファイルはどこに置く想定？

【Djangoのloggingの設定】
# settings.py に追加
LOGGING = {
    'version': 1,
    'handlers': {
        'file': {
            'class': 'logging.FileHandler',
            'filename': BASE_DIR / 'logs/dashboard.log',
        },
    },
    'root': {
        'handlers': ['file'],
        'level': 'WARNING',
    },
}


【エラーハンドリング】
CSVが読み込めないとき、列名が違うとき、などviews.pyで教えてくれるように。
try:
    with open(csv_path, ...) as f:
        ...
except FileNotFoundError:
    # エラー用テンプレートを返す、またはログに記録

【Gitによるバージョン管理】
git init
echo "venv/" >> .gitignore
echo ".env" >> .gitignore
echo "*.pyc" >> .gitignore
git add .
git commit -m "フェーズ1: 積み上げ棒チャート初期実装"

【バックアップ設計】
Linuxのcronで自動化するのが一般的？

【APIエンドポイントの設計】
python# HTML を返すビュー（今の実装）
def dashboard(request):
    return render(request, 'dashboard/index.html', context)

# JSONを返すビュー（フェーズ3向けに追加予定）
def yield_api(request):
    return JsonResponse({'dates': dates, 'datasets': datasets})

【サーバー側（Django側）のキャッシュ】
1日おきに読み込む設定はtimeout=86400（秒数で指定）にします。
------------------------------------------------------------------
cache.set('yield_data', data, timeout=86400)  # 86400秒 = 24時間
ただしこれだと「CSVを更新しても24時間は古いデータが表示される」という問題があります。解決策として、CSVを更新したタイミングでキャッシュを手動で消す仕組みを作るか、更新時刻を見て判断する方法があります。運用方法に合わせて設計するのが良いです。

## 4. Gunicornのワーカー数
まずGunicornの位置づけから説明します。
`python manage.py runserver`はDjangoの簡易サーバーで、**一度に1つのリクエストしか処理できません**。10人が同時にアクセスしたら9人は待たされます。

Gunicornは本番向けのアプリサーバーで、**複数のワーカー（処理担当）を並列で動かせます**。
Gunicorn（ワーカー数=4の場合）
├── ワーカー1 → Aさんのリクエストを処理中
├── ワーカー2 → Bさんのリクエストを処理中
├── ワーカー3 → Cさんのリクエストを処理中
└── ワーカー4 → 待機中
目安はCPUのコア数×2+1です。4コアのサーバーなら9ワーカーが一般的な設定です。社内ダッシュボードで同時アクセスが数人程度なら、当面は気にしなくて大丈夫です。
→数十人規模なので気にした方がよいかも？


【APIエンドポイントのメリット】
**現在の仕組み**から説明します。

今の実装はブラウザがページを開くたびに、Djangoがデータを全部まとめてHTMLを作って返しています。

ブラウザ「ページください」
→ Django「CSV読んで、HTML全部作って、はいどうぞ（全部入り）」
→ ブラウザ「画面全体を再描画」

グラフの日付範囲をスクロールバーで変えるたびに、毎回この「全部入り」のHTMLが返ってきて画面全体が再読み込みされます。重いですし、ちらつきます。

**APIエンドポイントがある場合**はこうなります。
【最初の一回】
ブラウザ「ページください」
→ Django「グラフの枠だけのHTMLを返します」
→ ブラウザ「枠を表示」

例：スクロールバーを動かしたとき
JavaScript「1月のデータだけください」
→ Django「{ dates: [...], values: [...] }（データだけ）」
→ JavaScript「グラフだけ書き換え」← ページ全体は変わらない

【cronの自動実行】
crontab -e
```

書き方はこのような形式です：
「分  時  日  月  曜日  実行するコマンド」

例えばDBバックアップを毎日深夜2時に実行する場合：
「0 2 * * * /path/to/backup_script.sh」

`*`は「毎回」を意味します。今回のダッシュボードで使うとすれば、例えばCSVを毎朝9時に別システムから自動取得したい場合などに活用できます：
「0 9 * * 1-5 /home/user/scripts/fetch_yield_csv.sh」
# 月〜金（1-5）の毎朝9時に実行

【新しいプロジェクトを作るとき】
# 既存プロジェクト
python manage.py runserver 8000
# 今回のプロジェクト
python manage.py runserver 8001



・バブルチャートでの施策効果の確認案。
　x軸を時系列、y軸を各工程、グラフにプロットする点はその位置でその工程が行った施策。バブルの大きさは施策をおこなう前の日の歩留まりと施策をおこなった後の歩留まりの差分により大きさが決まる。また色によって値が変化する。正の値は青。負の値は赤の点になる。


【メモ】
python -c "import ast; ast.parse(open('dashboard/views.py').read()); print('構文OK')"
3つの処理をセミコロンでつなげています。
open('dashboard/views.py').read() はファイルを開いて中身を文字列として読み込みます。
ast.parse(...) が核心です。astは「Abstract Syntax Tree（抽象構文木）」の略で、Pythonに標準で付属するライブラリです。Pythonのコードを実際に実行せず、文法として正しいかだけを解析します。括弧が閉じていない・インデントがおかしいといった構文エラーをここで検出します。
# 書き込み後は必ず行数確認
wc -l ファイル名
# 構文チェック（Pythonの場合）
python -c "import ast; ast.parse(open('views.py').read()); print('OK')"
# 先頭確認
head -3 ファイル名