# WeatherFX

零相依的網頁天氣特效。任何網頁在 `</body>` 前貼一行即可套用。

```html
<script src="https://jimmy-shian.github.io/weather/snow.js"></script>
<script src="https://jimmy-shian.github.io/weather/rain.js"></script>
<script src="https://jimmy-shian.github.io/weather/meteor.js"></script>
```

三者擇一。展示頁：`/weather/`、`/weather/rain.html`、`/weather/meteor.html`。

## 參數

可寫在套件網址（`snow.js?layers=5`）、`data-*` 屬性（`data-layers="5"`），或頁面網址（`page.html?layers=5`，優先權最高）。

| 參數 | 預設 | 說明 |
|---|---|---|
| `layers` | 3 | 積雪層數與雪人堆疊球數上限（1–12） |
| `start` | 30 | 幾秒後開始劇情變化 |
| `speed` | 1 | 劇情時間倍率（測試用 `speed=10`） |
| `level` | 0.55 | 積水高度（畫面比例 0.1–0.9） |
| `surfaces` | 常見卡片類別 | 可堆積元件的 CSS 選擇器；也可在元素加 `data-wx-surface` |
| `z` | 9000 | 畫布的 z-index |

頁面網址加 `?weather=rain`、`meteor`、`snow`、`off` 可直接切換或關閉。

## 劇情與互動

- **雪**：小雪 → 30 秒後變大，形成漸進不規則積雪（不自動生成雪人，雪人會逐漸被積雪覆蓋）。滑鼠滑過雪面推動滾球，滾球會減少積雪並依雪量長大，過大時自動崩解成雪堆；停下即可抓起雪球或雪人移動與融合疊合；高速丟出落地攤成雪堆，堆疊超過 `layers` 上限時隨機崩成雪堆或滾落。
- **雨**：小雨 → 30 秒後積水成魚缸、魚吃字，搭配水草、卵石與浮游微光；點擊水中投餌後魚群搶食並跟隨滑鼠，移太快魚會放棄。僅捲動頁面才會慢慢放水並出現排水渦流，停手即停；放乾後魚掙扎、變魚骨、消失，字復原後重新開始。
- **流星**：背景視差星空與流星 → 30 秒後隕石砸元件（點擊召喚隕石、長按蓄力召喚集束流星雨）→ 60 秒恐龍登場，被擊中化為恐龍骨頭 → 80 秒火山噴發、火山灰柱、熔岩裂縫與閃電。捲動頁面開啟黑洞引力蟲洞，時間倒流復原一切。

## JavaScript API

- `WeatherFX.use('rain', {speed: 5})`：切換特效與參數
- `WeatherFX.skip(30)`：快轉劇情秒數
- `WeatherFX.stop()`：停止並清除目前特效
- `WeatherFX.trigger(action)`：主動觸發互動事件
  - 雨模式支援：`drain`（放水）、`feed`（投餌）、`lightning`（閃電）、`splash`（水面波湧）
  - 流星模式支援：`meteor`（隕石）、`lightning`（閃電）、`rewind`（開啟蟲洞倒流）、`dino`（恐龍登場或吼叫）、`volley`（多發流星齊射）

吃字效果需要瀏覽器支援 CSS Custom Highlight API；不支援時魚只游不吃。
