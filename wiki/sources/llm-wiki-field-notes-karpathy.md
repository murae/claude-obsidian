---
type: source
title: "LLM-WIKI.md: Field Notes on a Knowledge Base That Maintains Itself"
address: c-000003
source_type: paper
author: "Andrej Karpathy"
date_published: 2026
url: "https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f"
confidence: high
key_claims:
  - "Most personal knowledge systems die of maintenance, not of bad ideas; move the bookkeeping to the model."
  - "The human owns judgment and the raw record; the model owns the wiki; the schema file belongs to both."
  - "Compile, don't retrieve: raw = source code, model = compiler, wiki = executable, queries = runtime."
  - "The value of the system is in the edges (wikilinks), not the nodes."
  - "Lint the wiki like code; a contradiction is information, not an error to paper over."
created: 2026-07-09
updated: 2026-07-09
tags:
  - source
  - paper
  - llm-wiki
  - knowledge-management
status: current
related:
  - "[[sources/_index]]"
  - "[[LLM Wiki Pattern]]"
  - "[[Andrej Karpathy]]"
  - "[[Compounding Knowledge]]"
  - "[[Source-First Synthesis]]"
  - "[[Persistent Wiki Artifact]]"
  - "[[Wiki vs RAG]]"
sources: []
---

# LLM-WIKI.md: Field Notes on a Knowledge Base That Maintains Itself

> [!info] 出典
> [[Andrej Karpathy]] の作業ノート（`llm-wiki.md`, v040426）を会議論文風に再フォーマットした文書。ユーザー提供の画像を取り込んだもの。原文は `.raw/images/llm-wiki-field-notes-karpathy-2026-07-09.md`（不変）。この文書がこのヴォルトが体現する [[LLM Wiki Pattern]] の原典にあたる。

副題: *A Short List of Rules for Letting the Model Keep the Notes*（モデルにノートを任せるための短いルール集）。

## Summary

個人の知識システムは「悪いアイデア」ではなく「保守」で死ぬ、という問題意識から出発する9つの原則。人間はソースの取捨選択と問いを担い、モデルが要約・リンク・突き合わせという台帳付けを担う。wikiは「積み上がる山」ではなく「複利で価値を増すコンパイル済み成果物」である、という [[Compounding Knowledge]] の核を簡潔に定式化している。

## 9つの原則（要旨）

1. **ソースは不変** — 保存物は `raw/` に着地したら編集しない。間違いは訂正ソースを追加する（歴史を書き換えない）。→ [[Source-First Synthesis]]
2. **レイヤーを分ける** — `raw/`（人間）/ `wiki/`（モデル）/ スキーマ（両者）。境界を曖昧にしない。→ [[Persistent Wiki Artifact]]
3. **wikiはモデルが所有** — 人間は選び・問い・考える。自分で台帳付けをしているなら、スキーマの記述が不十分。
4. **検索せずコンパイル** — RAGは毎回再導出し何も蓄積しない。`raw/`=ソースコード、モデル=コンパイラ、`wiki/`=実行ファイル、クエリ=実行時。→ [[Wiki vs RAG]]
5. **ソースは一度に一つ** — 良い取り込みはページ1枚増やすことではなく、含意をグラフ全体に波及させること。
6. **すべてをリンク** — wikilinkはグラフの可視エッジ。価値はノードではなくエッジにある。
7. **インデックスで辿る** — `index.md` を読み関連数ページを辿って統合する。総当たりはインデックスが実態を反映しなくなった兆候。→ [[Hot Cache]]
8. **知識をLintする** — 矛盾・低確信・孤立ページ・表記揺れを検出。矛盾はエラーではなく情報。
9. **小さく始める** — 1万ではなく10ソースから。実際に餌を与える小さなwikiが、放り出す美しい設計に勝る。

## Entities Mentioned

- [[Andrej Karpathy]] — 著者。[[LLM Wiki Pattern]] の originator。

## Concepts Reinforced

- [[LLM Wiki Pattern]] — 本文書はこのパターンの一次的な指針そのもの。
- [[Compounding Knowledge]] — 原則IV「compiled compounds / retrieved is rediscovered」が核。
- [[Source-First Synthesis]] — 原則I・IIの provenance 規律を裏づける一次資料。
- [[Persistent Wiki Artifact]] — 原則IIの3レイヤー分離を裏づける。
- [[Wiki vs RAG]] — 原則IV「Compile, Don't Retrieve」の直接的根拠。

---

## 日本語全訳

### 要旨
このファイルが存在するのは、たいていの個人知識システムが「悪いアイデア」ではなく「保守」によって死ぬからだ。集めるのは簡単、整理するのは難しく、相互リンクした50個のノートを最新に保つ作業は誰も二度はやらない。ここで示すパターンはその作業をモデルに移す。人間はソースを取捨選択して問いを立て、エージェントがファイリングし、リンクし、要約し、突き合わせる。どの節でも一貫する筋は同じだ。人間が判断と生の記録を所有し、モデルが台帳付けを所有し、wikiは「積み上がる山」ではなく「複利で価値を増すコンパイル済み成果物」である。

### I. ソースは不変（イミュータブル）である
保存するものはすべて `raw/` に着地し、着地したあとは二度と編集しない。記事、書き起こし、PDF、スクリーンショット。これが真実の源泉であり、その唯一の役目はwikiを組み立てる元になることだ。ソースが間違っているなら訂正用のソースを追加する。歴史を書き換えてはいけない。生ファイルを手で編集し始めた瞬間、記録の系が2つになり、どちらが正しいかを判別する術を失う。

### II. レイヤーを分ける
3つのレイヤー、3人の所有者。`raw/` は不変のソースを保持し、あなたのものだ。`wiki/` は生成ページを保持し、モデルのものだ。単一のスキーマファイル（`CLAUDE.md` か `AGENTS.md`）がルールを保持し、両者のものだ。曖昧にしてはいけない。モデルが `raw/` に書き込んだり、あなたが議論に勝つために `wiki/` を手で調整した時点で、システムを信頼に足るものにしていた境界は失われる。

### III. wikiはモデルが所有する
wikiページを自分で書くことはめったにない。あなたの仕事は `raw/` に何を入れるかを選び、問いを立て、考えることだ。モデルの仕事は人間が避けたがる部分――要約し、相互参照し、正しいエンティティの下にファイリングし、新しいものが届いたら隣接ページを更新すること――である。もしあなた自身が台帳付けをしているなら、それはモデルの問題ではなくスキーマの記述が不十分なのだ。

### IV. 検索せず、コンパイルせよ
これはRAGではない。RAGはクエリのたびに生のチャンクから答えを再導出し、何も蓄積しない。ここではソースを一度だけ、構造化されリンクされたページへとコンパイルし、問いはその組み上がった成果物から答える。このアナロジーは成り立つ――`raw/` はソースコード、モデルはコンパイラ、`wiki/` は実行ファイル、クエリは実行時だ。コンパイルされた知識は複利で増え、検索される知識は毎回「再発見」されるだけだ。

### V. ソースは一度に一つずつ取り込む
`raw/` にファイルを1つ落とし、モデルに取り込みを指示する。良い取り込みとは新しいページが1枚増えることではない。そのソースの含意をグラフ全体にわたって追跡し、新しい事実が変化させるすべてのページに手を入れることだ。週末に自分のデジタル人生を一括インポートしても、生まれるのは山であってwikiではない。山がまだ形成途上のあいだは何一つリンクされないからだ。

### VI. すべてをリンクする
どのページも wikilink によって他のページとつながり、どの wikilink もグラフ上の目に見えるエッジになる。これこそ Obsidian をフロントエンドに選ぶ理由だ。グラフビューは、クラスタが形成され、ハブが立ち上がり、誰もリンクしなかった孤立ノードが見えるようにする。5つのページに登場するのにどこにもリンクしていないエンティティは、取り込みが手抜きだった証拠だ。このシステムの価値はノードではなくエッジにある。

### VII. インデックスで辿る
モデルは `index.md` を読み、関連する数ページを辿り、統合することで答えに到達すべきだ。ヴォルト全体をコンテキストに読み込んで答えるのではない。数百の記事と数十万語のwikiでも、インデックスが正直であれば十分に速い。もしモデルが問いのたびにコーパスを総当たりしているなら、インデックスが実態を反映しなくなっているということであり、手入れが必要だ。

### VIII. 知識をLintする
wikiをコードのように扱い、ヘルスチェックを走らせる。モデルに、ページ間の矛盾を見つけさせ、確信度の低い主張を洗い出させ、孤立ページを列挙させ、表記が二通りに割れたエンティティにフラグを立てさせる。矛盾は隠すべきエラーではなく情報だ。それはたいてい2つのソースが食い違っていることを意味し、どこを見ればよいかが分かる。Lintを飛ばすことこそ、グラフは立派に見えたままwikiが静かに腐っていく道である。

### IX. 小さく始める
1万個ではなく10個のソースから始める。検索エンジンを足したり、フロントマターを凝ったり、20個のルールを持つスキーマを作ったりする前に、取り込み・クエリ・Lintが自然にこなせるようにする。最初の数回の取り込みには監督が要る。命名規則は変わるし初期のページは雑然とする――それが普通だ。週3で放り出す美しいアーキテクチャよりも、実際に餌を与え続ける小さなwikiのほうが勝る。

---

*© 2026 A. Karpathy. 本資料の個人利用は許諾される。これは、LLM保守型知識ベースに関する著者の作業ノート（llm-wiki.md, v040426）を会議論文風の体裁へ独立に再フォーマットしたものである。自由に利用可能。アイデアはモデルの変化に応じて改訂されうる。*
