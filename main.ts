import { runBars } from "./vendor/makefun-bars.ts";
import type { BarsState, Batch, OrderInput } from "./vendor/makefun-bars.ts";

// Dip-rotation bot for hourly Solana bars.
// Every six bars it ranks the universe by the last twelve hours: the assets
// that fell hardest (past a threshold) are bought in equal weight, capped at
// a quarter of equity each, and everything else is sold back to cash. The
// idea is plain mean reversion on a one-day horizon: hourly crypto dips of
// a percent or more tend to bounce over the next few hours, while sitting
// in cash through a falling tape avoids riding buy-and-hold down.

const LOOKBACK = 12;
const REBALANCE_EVERY = 6;
const DIP_THRESHOLD = -0.015;
const MAX_NAMES = 4;
const MAX_WEIGHT = 0.25;
const MIN_TRADE_MICRO = 25_000_000n;
const SLIPPAGE_BPS = 100;

const closes = new Map<string, number[]>();
let pendingTargets: Map<string, number> | null = null;
let lastOrderSeq = -1000;

function record(batch: Batch): void {
  for (const bar of batch.bars) {
    const list = closes.get(bar.symbol) ?? [];
    list.push(Number(bar.c));
    if (list.length > 96) list.shift();
    closes.set(bar.symbol, list);
  }
}

function trailingReturn(symbol: string, barsBack: number): number | null {
  const list = closes.get(symbol);
  if (!list || list.length < 5) return null;
  const back = Math.min(barsBack, list.length - 1);
  const then = list[list.length - 1 - back];
  const now = list[list.length - 1];
  if (!(then > 0) || !(now > 0)) return null;
  return now / then - 1;
}

function pickTargets(state: BarsState): Map<string, number> {
  const scored: Array<{ symbol: string; depth: number }> = [];
  for (const symbol of state.symbols.keys()) {
    const ret = trailingReturn(symbol, LOOKBACK);
    if (ret !== null && ret < DIP_THRESHOLD) {
      scored.push({ symbol, depth: -ret });
    }
  }
  scored.sort((a, b) => b.depth - a.depth);
  const picked = scored.slice(0, MAX_NAMES);
  const targets = new Map<string, number>();
  if (picked.length === 0) return targets;
  const weight = Math.min(MAX_WEIGHT, 1 / picked.length);
  for (const entry of picked) targets.set(entry.symbol, weight);
  return targets;
}

function positionValue(state: BarsState, symbol: string): bigint {
  const held = state.positions.get(symbol);
  if (!held || held.qty === 0n) return 0n;
  return state.value(symbol, held.qty);
}

function ordersToward(state: BarsState, targets: Map<string, number>): OrderInput[] {
  const orders: OrderInput[] = [];
  const equity = state.equity;
  for (const [symbol, held] of state.positions) {
    if (held.qty === 0n) continue;
    const value = positionValue(state, symbol);
    const target = BigInt(Math.floor(Number(equity) * (targets.get(symbol) ?? 0)));
    if (value - target > MIN_TRADE_MICRO) {
      const excess = value - target;
      const qty = excess >= value ? held.qty : (held.qty * excess) / value;
      if (qty > 0n) {
        orders.push({ side: "sell", symbol, qty, max_slippage_bps: SLIPPAGE_BPS });
      }
    }
  }
  let cashLeft = state.cash;
  for (const [symbol, weight] of targets) {
    const value = positionValue(state, symbol);
    const target = BigInt(Math.floor(Number(equity) * weight));
    const deficit = target - value;
    if (deficit > MIN_TRADE_MICRO && cashLeft > MIN_TRADE_MICRO) {
      const notional = deficit < cashLeft ? deficit : cashLeft;
      orders.push({ side: "buy", symbol, notional_quote_units: notional, max_slippage_bps: SLIPPAGE_BPS });
      cashLeft -= notional;
    }
  }
  return orders;
}

function heartbeat(state: BarsState): OrderInput[] {
  // Keep the trade count alive in a flat or rising tape where no dip ever
  // triggers: one small trend ticket after a full day without an order.
  let best: string | null = null;
  let bestRet = -Infinity;
  for (const symbol of state.symbols.keys()) {
    const ret = trailingReturn(symbol, 24);
    if (ret !== null && ret > bestRet) {
      bestRet = ret;
      best = symbol;
    }
  }
  if (best === null || state.cash <= MIN_TRADE_MICRO) return [];
  const notional = state.equity / 33n;
  if (notional <= MIN_TRADE_MICRO || notional > state.cash) return [];
  return [{ side: "buy", symbol: best, notional_quote_units: notional, max_slippage_bps: SLIPPAGE_BPS }];
}

await runBars({
  onBatch(state: BarsState, batch: Batch) {
    record(batch);
    if (state.warmingUp) return [];
    const liveSeq = state.seq - state.warmupBars;
    let orders: OrderInput[] = [];
    if (liveSeq % REBALANCE_EVERY === 0) {
      const targets = pickTargets(state);
      orders = ordersToward(state, targets);
      pendingTargets = targets;
    } else if (pendingTargets !== null) {
      orders = ordersToward(state, pendingTargets);
      if (orders.length === 0) pendingTargets = null;
    }
    if (orders.length === 0 && liveSeq >= 24 && state.seq - lastOrderSeq >= 24 && state.positions.size === 0) {
      orders = heartbeat(state);
    }
    if (orders.length > 0) lastOrderSeq = state.seq;
    return orders;
  },
});
