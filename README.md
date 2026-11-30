# Impra chart terminal: selected modules

The charting side of [Impra Finance](https://imprafinance.com), a live trading platform I designed, built and run.
It's a TradingView-style chart drawn on HTML Canvas, with no chart library.

**See it live:** [imprafinance.com/trade](https://imprafinance.com/trade). No sign-up needed.

![The live chart with Bollinger Bands, EMA, RSI and MACD](docs/screenshot.png)

## What's in this repo

The chart's self-contained modules, copied from the production code:

- **`src/indicators/`**: 27 indicators, from the math to the settings windows and the Canvas drawing.
  Volume, SMA, EMA, WMA, Hull MA, VWAP, Bollinger Bands, Keltner and Donchian Channels, Ichimoku Cloud,
  Parabolic SAR, Supertrend, Pivot Points, RSI, MACD, Stochastic, Stochastic RSI, ATR, ADX, DMI, CCI,
  Williams %R, Momentum, Rate of Change, Awesome Oscillator, OBV and Money Flow Index.
  Names, inputs and defaults follow TradingView's, so traders feel at home.
- **`src/chart/`**: how a chart looks and behaves: colors, price and time scales, the status line, time zones,
  chart types, order and trade lines on the chart, and the Chart Settings window.
- **`src/draw/`**: settings, templates and pickers for the drawing tools.
- **`src/shared/timeframes.js`**: the timeframe list every chart shares.

The page that ties these together stays private, as does the rest of the platform: the trading engine,
wallets and deposits, accounts and the phone app. It handles real money. I'm happy to walk through any
of it on a call.

## How it's built

- Plain JavaScript, no framework and no dependencies.
- Each file works both as a browser script and as a Node module, so the logic is tested without a browser.
- Settings are saved in the browser. These modules never call a server.

## Tests

```
npm test
```

Runs the 12 test files with Node's built-in test runner. No install needed, Node 20 or newer.

---

© 2026 Gssan Abo Allaban. Shared for review. All rights reserved.
