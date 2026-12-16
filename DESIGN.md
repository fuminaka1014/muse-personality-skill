# 設計メモ

## 公開実装から学んだこと

2026年12月16日に次の GitHub の実装を確認した。いずれもコミュニティの事例で、Meta の仕様保証ではない。

- [awesome-muse-skills](https://github.com/aicodedecode/awesome-muse-skills#readme) は本文をチャットに貼る方法を紹介する。[100x](https://github.com/aicodedecode/awesome-muse-skills/blob/HEAD/skills-imported/100x/SKILL.md) は発動条件を狭めている。今回も文章の校正と本人の性格変更を区別する。
- [muse-atlassian-skill](https://github.com/RobertDeRose/muse-atlassian-skill/blob/HEAD/confluence/SKILL.md) は操作と設定を切り分ける。性格にも確認、変更、解除を設け、持ち越す情報を短い設定文にまとめる。
- [muse-plex-skill](https://github.com/RobertBergman/muse-plex-skill/blob/HEAD/gadget-plex-musicplayer/SKILL.md) は機器上のコマンドと利用条件を明示する。こちらは外部コマンド不要で会話が成立するようにして、既存の音声スキルとの分担を明示する。

## 体験の設計

同じ「やる気が出ない」に、作業を小さく切る人、先に休ませる人、遊びに変える人がいる。返答の第一手、言葉遣い、読み上げ原稿の言葉の区切りを一組にした8人を用意する。愛着は本人が選んだ呼び名や、以前の小さな成功を時々思い出すことで育てる。利用頻度や連続日数は評価しない。

初期状態は通常。比較は状態を変えず、決定で有効化する。差分調整は他の設定を保つ。一回限りの指定は処理後に戻す。解除で通常に戻り、復元には本人が持つ設定文を使える。会話を越えた保存は環境と本人の希望に依存する。

[irodori-cpu](https://github.com/nyosegawa/irodori-cpu) は Muse でも利用できる音声合成ランタイムで、話者や速度などを音声側で扱う。このスキルはその前段で本文を整える。プレビューでも合成や再生は行わない。確認時は同じ質問で文章と読み上げ原稿を比較し、固有名詞や時刻の保持、一時変更後の復帰、設定解除を確認する。
