# 墨跡臨摹 Trace Ink

一款專為手寫筆（Apple Pencil / S-Pen / 繪圖板）與行動裝置打造的數位書法、硬筆練字、臨摹寫卡片與臨摹寫春聯網頁應用（**Nawa 免費小作品**之一，拜 AI 進步所賜，下班閒暇靠 **Vibe Coding** 打造）。

[🌐 立即線上使用](https://nawanae.github.io/trace-ink/) · [🏠 Nawa 主頁](https://nawanae.github.io/) · [🐛 問題回報 (Issues)](https://github.com/NawaNae/trace-ink/issues) · [💬 Discord 社群](https://discord.gg/jpDpu6gUme) · [☕ Buy Me a Coffee](https://nawanae.github.io/coffee.html)

---

## 核心特色

- **底層手寫筆壓感引擎**：採用原生 Pointer Events、`getCoalescedEvents()`（120Hz–240Hz 高頻取樣）、`pressure`、`tiltX / tiltY` 與 `desynchronized` 低延遲 Canvas 2D 渲染，並提供防誤觸模式（僅感應筆尖）。
- **多元軟硬筆刷材質**：軟毫毛筆（提按飛白）、平尖鋼筆（斜角傾角筆鋒）、秀麗軟筆、硬筆簽字筆、2B 素描鉛筆（側鋒排線陰影）、水彩暈染筆與橡皮擦。自由調整筆色、粗細、壓感靈敏度、軟硬度與墨色濃淡。
- **豐富紙張材質與格線**：
  - 材質：溫潤宣紙、灑金宣紙、素雅白紙、象牙筆記紙、復古牛皮紙、玄黑描金卡，以及多款春聯紅紙與賀卡紙材。
  - 格線：米字格、田字格（四方格）、九宮格、回宮格、作文稿紙、筆記橫線、斜線輔助線、方格紙、無格白紙，支援直排（右至左）與橫排排版。
- **三種練字模式**：
  - **臨摹疊字**：半透明底字可疊於格線後方（無格紙亦可流暢顯示），可調透明度、顏色與字體佔格比例。
  - **分割對臨**：分割螢幕顯示原文範本，畫布隱藏底字自由發揮。
  - **自由書寫**：純粹的紙與筆創作空間。
- **臨摹寫卡片（賀卡創作）**：支援多種卡片形狀（橫式、直式、方形、圓角、拱門等）、正反面切換、邊框樣式、郵票／貼飾與祝福語範本，手寫完成即可匯出分享。
- **臨摹寫春聯**：提供 **45° 斗方單字** 與 **傳統三件組（上聯／下聯／橫批）** 版式，搭配灑金紅紙與春聯吉語範本，輕鬆練習並創作個人手寫春聯。
- **經典文學庫與簡繁轉換**：內建唐詩宋詞、佛經抄經（心經、金剛經等）、國學經典、日文平片假名與俳句、永字八法；支援自訂文本與 OpenCC 即時簡繁轉換。
- **開源多字體優先排序**：內建霞鶩文楷、芫荽體、cwTeX 楷體、馬善政毛筆、志莽行書、龍藏體、劉建毛草、Klee One、Yuji Syuku、Zen Kurenaido、思源宋/黑體，支援自訂 `font-family` 多層優先順序。
- **本機作品集與一鍵分享**：使用 IndexedDB 保存高畫質作品，支援加蓋自訂朱砂落款印章、下載 PNG、複製到剪貼簿與行動裝置原生 Web Share 分享。

## 開發與建置

```bash
# 安裝依賴
npm install

# 啟動開發伺服器
npm run dev

# 型別檢查與建置靜態輸出
npm run build
```

## 第三方資源與函式庫說明

本專案使用之開源字型（透過 Google Fonts 載入，如霞鶩文楷、芫荽體、cwTeX 楷體、思源宋/黑體等）及前端函式庫（React、Vite、Tailwind CSS、Lucide、OpenCC 等），其著作權與授權條款均依各原權利人規定辦理。若另行使用或部署，請自行遵守原條款。

---

## 💬 問題回報與社群交流

- **🐛 Bug 回報與功能建議**：[Trace Ink Issues](https://github.com/NawaNae/trace-ink/issues)
- **💬 Discord 社群**：[加入 Discord](https://discord.gg/jpDpu6gUme)（遇到問題也可以直接進 Discord 找我協助，或交流分享你的練習作品）
- **🏠 更多 Nawa 免費小作品**：[Nawa 主頁](https://nawanae.github.io/)

## ☕ 支持作者

拜 AI 進步所賜，這些免費小作品都是下班閒暇靠 **Vibe Coding** 做出來並免費開放使用，完全零壓力：

- **⭐ 免費支持**：有 GitHub 帳號的話，歡迎幫 [NawaNae/trace-ink](https://github.com/NawaNae/trace-ink) 按一顆 **Star** ⭐，遇到問題也可以直接進 [Discord](https://discord.gg/jpDpu6gUme) 找我協助或分享練習作品！
- **☕ Buy Me a Coffee**：如果覺得好用、寫春聯或卡片幫上了忙，歡迎請作者喝杯咖啡（也能幫忙補貼 **AI Token 費用**）：
  - 贊助說明頁（含 QR Code 與詳細說明）：[https://nawanae.github.io/coffee.html](https://nawanae.github.io/coffee.html)
  - 綠界（ECPay）直接贊助連結：[https://p.ecpay.com.tw/D19FB](https://p.ecpay.com.tw/D19FB)

> ℹ️ **手續費透明說明**：透過綠界（ECPay）贊助時，金流平台會依付款管道（如信用卡、ATM 轉帳、超商代碼等）扣除不同費率的手續費，且各管道最低金額門檻亦不相同；實際金額與費用請以綠界結帳頁面顯示為準。詳細資訊與 QR Code 請見 [Buy Me a Coffee 說明頁](https://nawanae.github.io/coffee.html)。

## 📄 授權條款

本專案採用 **Nawa 原始碼公開非商業授權條款（Source-Available Non-Commercial License）**，完整條文請參閱 [`LICENSE`](./LICENSE)。核心摘要如下：

1. ✅ **允許檢視與個人非商業使用**：允許檢視原始碼、學習研究、下載或本機編譯供個人非商業使用。
2. 🚫 **不得改作競爭作品與未經授權再散佈**：未經作者（Nawa / NawaNae）事前書面授權，禁止修改、改作、重新包裝、再散佈或建立相同、近似或具競爭性質之軟體、網頁、應用或商業服務，亦不得移除或篡改原作者著作權聲明。
3. 📦 **第三方資料、API 與資源授權照舊**：專案中引用之字型、文本資料與開源函式庫均依各原權利人條款辦理；如需額外權限或 API 金鑰，須由使用者自行向原單位申請，本專案不代為轉授權亦不保證配額或可用性。
4. 🤖 **禁止用於 Anthropic Claude 訓練**：明確禁止將本專案之任何原始碼、文件、資源或資料集用於訓練、微調（fine-tuning）、蒸餾（distillation）或建置 Anthropic 旗下之 **Claude** 系列模型及相關 AI 訓練流程。
