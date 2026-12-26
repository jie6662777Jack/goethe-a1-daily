# 歌德A1每日单词 / Goethe A1 Daily Words

免费、无需登录的德语A1单词学习网站，每天20个词，间隔重复复习。
Free, no-login German A1 vocabulary trainer: 20 new words a day with spaced repetition.

![screenshot placeholder](docs/screenshot.png)

## 功能 / Features

- 652个歌德学院 Start Deutsch 1 官方词表词条（必会325 / 认读327），中文释义、例句、记忆钩子
  652 entries from the Goethe-Institut Start Deutsch 1 word list, with Chinese meanings, examples and memory hooks
- 每天20个新词，先教后测；错词反复出现，连续答对3次才过
  20 new words/day, teach-then-test; wrong words repeat until 3 consecutive correct answers
- SRS间隔重复：1/3/7/14/30/60天
  Spaced repetition boxes: 1/3/7/14/30/60 days
- 题型：德→中、中→德、听力、填空、拼写（内置完整QWERTZ键盘）
  Question types: DE→ZH, ZH→DE, listening, cloze, spelling (built-in full QWERTZ keyboard)
- der蓝 / die红 / das绿 冠词配色；在线发音；影子跟读
  Article colours (der blue, die pink, das green), online TTS, shadowing practice
- 进度存在浏览器 localStorage，无账号、无服务器
  Progress in localStorage; no account, no server

## 使用 / Usage

直接用浏览器打开 `index.html` 即可，或部署到任意静态托管。
Open `index.html` in a browser, or deploy to any static host.

重新构建 / Rebuild:

```bash
python3 gen_forms.py   # regenerate data/forms.json
python3 build.py       # merge data/*.json -> index.html
node test-srs.js && node test-session.js && node test-audit.js
```

## 数据来源 / Data source

词表来自歌德学院官方 Start Deutsch 1 Wortliste；中文释义、例句与记忆钩子为本项目原创。
Word list from the official Goethe-Institut Start Deutsch 1 Wortliste; Chinese meanings, examples and hooks are original to this project.

## License

MIT
