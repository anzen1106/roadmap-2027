"""claude.ai で公開する1枚のページ（アーティファクト）を作る。

使い方:  python3 build_artifact.py . roadmap-2027.html

index.html・style.css・app.js と images/ の画像を、1つの HTML にまとめる。
画像はページの中に直接入れるので、別ファイルの読み込みに失敗してカードが無地になることがない。
できた HTML を claude.ai のアーティファクトとして公開する（同じ URL に上書きすれば、リンクは変わらない）。
"""
import sys, os
src, out_path = sys.argv[1], os.path.abspath(sys.argv[2])
os.chdir(src)
html = open('index.html').read()
body = html[html.index('<body>') + 6:html.index('</body>')].replace('<script src="app.js"></script>', '')
out = f'''<title>2027ロードマップ作成会</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@400;500;700&display=swap" rel="stylesheet">
<style>
{open('style.css').read()}
</style>
{body.strip()}
<script>window.ROADMAP_EMBED = true;</script>
<script>
{open('app.js').read()}
</script>
'''
# 画像はページの中に直接入れる（別ファイルの読み込みに失敗して、カードが無地になるのを防ぐ）
import re, base64
def inline(m):
    path = m.group(0)
    return 'data:image/webp;base64,' + base64.b64encode(open(path, 'rb').read()).decode()
out = re.sub(r'images/(?:bg[1-8]|cover)\.webp', inline, out)
assert 'images/bg' not in out and 'images/cover' not in out
open(out_path, 'w').write(out)
print("built", len(out))
