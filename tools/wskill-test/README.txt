武器スキルのテスト道具（Node.js）
  npm i @napi-rs/canvas
  node check.js   … 211種のid・重複・似すぎの検査
  node calib.js   … 威力の補正値を計算して client/js/wskill-cal.js を書き出す（スキルを直したら、もう一度実行）
  node peaks.js   … 全スキルの一番派手な瞬間を画像にする（peak_0.png〜）
  node lot.js     … 抽選が意図どおりに働くかの確認
※ harness.js / 各ファイルの先頭にある path を、自分のフォルダに合わせて書き換えてください。
