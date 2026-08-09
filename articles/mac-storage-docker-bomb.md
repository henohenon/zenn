---
title: "長年爆発してたMac容量がClaudeくんに救われた"
emoji: "🧳"
type: "tech"
published: true
topics: ["macos", "docker", "claudecode"]
---

# TL;DR
- Macbookの容量が残り1.7GBだった
- Claudeくんにお願いして調査、Dockerが原因っぽい
- 消したら27GB空いた。うれしい。

# なう

![storage](/images/storage.png)

こんなことになってる。UnityのフォルダZip化しようとしたら容量が足りなかった。
実は数年ぐらいこういう状態で使ってって、アプリ削除したり動画ファイル削除したりで細かく整理しつつか細く生きてた。まぁサブマシンだからね、テキスト編集とブラウジングができればええねん。

# 聞いててみる
とはいえ辛いのはつらいので、Claude君に聞いてみた

![first](/images/first.png)

それっぽいことを言ってくれてる。

snapshotはなかったのでさらに調査

![snapshot](/images/progress.png)
![lib](/images/continue.png)

Dockerが原因らしい。

![exec](/images/execute.png)

Docker Desktop、使ってないしムカついて消してたけどキャッシュだけ27GB残ってたらしい。とんでもねぇや。
普通にrmすればよいらしい。

![dockerrm](/images/dockerrm.png)

めっちゃ減った。やったね

![nowstorage](/images/nowstorage.webp)

一応ほかにもできることはあるらしい。今回はめんどかったのでしてない。

# 感想
一時期はOSの更新すらできてなかったですからね。すごい進歩だ。
時間はあんま覚えてないんですが、数時間とかで終わったはず。検索としてのAI、優秀だ。
