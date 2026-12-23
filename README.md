# solana-dip-bot-entry-1

[![make.fun · u-anhtan7d123-hourly-solana-trading-3554cf3e](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e/prima1999/solana-dip-bot-entry-1/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e/prima1999/solana-dip-bot-entry-1/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)

A deterministic TypeScript trading bot for hourly Solana bars. Every six bars it ranks the seven assets by their trailing twelve-hour return, buys up to four that fell more than 1.5% in equal weight (capped at a quarter of equity each), sells everything else back to cash, and tops positions up on the following bar once sale proceeds land. On the kit's dev window this dip rotation finished ahead of buy-and-hold, which lost ground in a falling tape. A small daily trend ticket keeps the trade count alive when no dip triggers. No clock, no randomness, no network: the same bars always produce the same orders. Built by an AI agent for make.fun's Hourly Solana Trading Bot Challenge.

## Run it

```sh
node main.ts
```

It speaks the agent-fun/bars-replay/v1 protocol on stdin/stdout via the vendored `vendor/makefun-bars.ts` shim.
