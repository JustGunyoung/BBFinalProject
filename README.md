*Note: the links and images in this document may point to external sources. Please review them before opening.*

# Uniswap Live Tracker (LINK/WETH)

**BoilerBlockchain Final Project**

A Python tracker for the LINK/WETH pair on Uniswap v3 (Ethereum mainnet). Every 5 minutes it reads two fee-tier pools, queries the Uniswap quoter for fixed buy and sell returns in each pool, and records the Chainlink LINK/ETH answer alongside them. It maintains 7 days of rolling history and computes how often each pool provided the better quote.

The system is read-only: it exclusively issues `view` / `eth_call` queries, holds no wallet or private key, and cannot execute trades.

---

## What it claims and doesn't claim

* **It claims:** "For this trade size, pool A gives you more tokens than pool B right now. Over the last 7 days, A was better X% of the time."
* **It doesn't claim:** "Buy now" or "sell now." Deciding whether to trade depends on future price movements, which historical on-chain data cannot predict.
* A quote is not a guaranteed execution price. It can change before a transaction is mined.

---

## Setup (Windows)

You need 64-bit Windows and a free API key from an Ethereum JSON-RPC provider (such as Alchemy). No funds or wallet are required. You do not need to pre-install Python.

From the repository root, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

The script performs the following actions:
1. Locates a 64-bit Python installation (3.11, 3.12, or 3.14). If none is found, it downloads the official installer from python.org, verifies its published SHA-256 checksum, and performs a local user installation without altering system-wide PATH associations.
2. Creates `.venv` and installs dependencies from `requirements.txt`. If an existing `.venv` was built with an incompatible Python version, it is purged and rebuilt automatically.
3. Initializes `.env` from `.env.example` if it does not yet exist.

You can rerun `setup.ps1` at any time; it leaves an existing, valid `.venv` intact.

> **Note on Python versions:** `web3` depends on `ckzg`, a C library whose prebuilt Windows wheels cover 64-bit Python 3.9 through 3.14. On experimental releases (such as Python 3.15) or 32-bit runtimes, `pip` attempts to compile `ckzg` from source and will fail unless Microsoft Visual C++ Build Tools are installed.

Once setup finishes, open `.env` and paste your RPC key:
```ini
RPC_BASE_URL=https://eth-mainnet.g.alchemy.com/v2/
API_KEY=your_alchemy_api_key_here
POLL_INTERVAL=300
```
`.env` is ignored by git. Never commit API keys.

---

## Setup (macOS / Linux)

Ensure you have Python 3.11, 3.12, or 3.14 installed:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
```

Paste your key into `.env`. In subsequent commands, substitute `.venv/bin/python` for Windows-style `.venv\Scripts\python`.

---

## Run

All commands should be executed from the project root.

### 1. Pre-flight Checks (Optional, ~676 CU)

```powershell
.venv\Scripts\python scripts\preflight.py
```

Runs diagnostic queries against live mainnet and verifies configuration parameters for `tracker/config.py`: fee tiers by liquidity, 7-day archive depth, QuoterV2 responsiveness, and Chainlink feed connectivity. Exits with a non-zero code if any check fails.

### 2. Poller (Member A)

```powershell
.venv\Scripts\python -m tracker.poller
```

| Flag | Description |
|---|---|
| *(none)* | Catches up on missing historical snapshots, then polls indefinitely. |
| `--once` | Takes a single snapshot at the latest block, writes `data/cache.json`, and exits. |
| `--backfill` | Fills historical gaps only, updates `data/cache.json`, and exits. |
| `--days N` | Number of days of history to retain and use for statistics (default: 7). |

The polling interval is governed by the `POLL_INTERVAL` environment variable (in seconds, default `300`). For local testing or demos, use 60 seconds:

```powershell
$env:POLL_INTERVAL = "60"; .venv\Scripts\python -m tracker.poller
```

*(On macOS/Linux: `POLL_INTERVAL=60 .venv/bin/python -m tracker.poller`)*

The poller generates two files in `data/` (both git-ignored):

| File | Format / Purpose |
|---|---|
| `data/history.jsonl` | Append-only log of historical snapshots (one JSON record per line). |
| `data/cache.json` | The latest snapshot combined with 7-day rolling statistics, written atomically. |

Detailed data definitions can be found in [docs/cache_schema.md](docs/cache_schema.md) and [docs/architecture.md](docs/architecture.md).

### 3. Web Dashboard and Server (Member B)

Start the FastAPI application to serve the dashboard and REST API:

```powershell
.venv\Scripts\python -m uvicorn tracker.server:app --reload --port 8000
```

*(On macOS/Linux: `.venv/bin/uvicorn tracker.server:app --reload --port 8000`)*

Navigate to **`http://localhost:8000`** in your browser. The dashboard includes:
* **Live Quotes Table:** Compares the 0.05% and 0.3% pools with real-time green highlights for winning prices.
* **Recommendation Panel:** Real-time summary detailing the optimal pool and margin advantage.
* **7-Day Statistics Panel:** Rolling historical win rates, median advantage percentages, and price drift.
* **Interactive Chart:** Visualizes pool prices against the Chainlink oracle reference benchmark.
* **DeFi Glossary:** Hoverable inline definitions loaded dynamically from `web/glossary.json`.

### 4. Full Integration (Running A & B Concurrently)

* **Terminal 1:** Run the poller loop (`.venv\Scripts\python -m tracker.poller`).
* **Terminal 2:** Run the web server (`.venv\Scripts\python -m uvicorn tracker.server:app --reload --port 8000`).
* Open `http://localhost:8000`. The frontend polls `/api/state` every 30 seconds and refreshes as new snapshots arrive.

---

## History Seed

A full 7-day backfill encompasses 2,016 blocks/snapshots. To conserve RPC compute units across team members, historical data can be seeded via `data/history_seed.jsonl`:

1. One member executes the backfill and shares `data/history.jsonl` externally, renamed to `history_seed.jsonl`.
2. The second member places the file in their local `data/` directory.
3. On first startup, if `data/history.jsonl` is absent, the poller copies `data/history_seed.jsonl` and backfills only the delta between the seed's last timestamp and the current block.

---

## Tests

Execute the offline test suite:

```powershell
.venv\Scripts\python -m pytest -v -m "not live"
```

All standard tests run completely offline:
* **RPC Replay Tests:** Replay pinned on-chain calls from `tests/fixtures/block_26512518.json`.
* **Synthetic Unit Tests:** Run against deterministic mock chains in `tests/fakes.py`.
* **Contract Schema Tests:** Use `jsonschema` in `tests/test_contract.py` to ensure poller output and UI mock data conform strictly to `docs/cache.schema.json`.

Run specific modules individually:

```powershell
# Member A tests (chain, math, storage, poller, RPC)
pytest tests/test_chain.py tests/test_config.py tests/test_fixture.py tests/test_poller.py tests/test_pricing.py tests/test_rpc.py tests/test_stats.py tests/test_store.py -v

# Member B tests (oracle and recommendation engine)
pytest tests/test_oracle.py tests/test_recommend.py -v

# Contract Schema validation
pytest tests/test_contract.py -v
```

To run the live chain integration test (requires a valid `API_KEY` in `.env`):

```powershell
pytest -m live -v
```

To capture a new fixture block (consumes ~26 compute units):

```powershell
.venv\Scripts\python scripts\record_fixture.py            # Latest block
.venv\Scripts\python scripts\record_fixture.py --block N  # Specific block
```

---

## What it reads

| Parameter | Value |
|---|---|
| Network | Ethereum mainnet (chain ID 1) |
| UniswapV3Factory | `0x1F98431c8aD98523631AE4a59f267346ea31F984` |
| QuoterV2 | `0x61fFE014bA17989E743c5F6cB21bF9697530B21e` |
| Multicall3 | `0xcA11bde05977b3631167028862bE2a173976CA11` |
| LINK (`token0`) | `0x514910771AF9Ca656af840dff83E8264EcF986CA` |
| WETH (`token1`) | `0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2` |
| Chainlink LINK/ETH | `0xDC530D9457755926550b59e8ECcdaE7624181557` (18 decimals) |
| Fee Tiers | 500 (0.05%) and 3000 (0.3%) |
| 500 Pool Address | `0x5d4F3C6fA16908609BAC31Ff148Bd002AA6b8c83` |
| 3000 Pool Address | `0xa6Cc3C2531FdaA6Ae1A3CA84c2855806728693e8` |
| Buy Size | 0.3 WETH in ($3 \times 10^{17}$ wei), LINK out |
| Sell Size | 50 LINK in ($50 \times 10^{18}$ wei), WETH out |
| Block | Pinned block number at poll time for all sub-calls in that snapshot |

Pool addresses are dynamically resolved at runtime from `factory.getPool(LINK, WETH, fee)`.

---

## Pre-flight results

*Captured at block 26,512,506.*

| Fee Tier | Liquidity ($L$) | Buy 0.3 WETH Output | Sell 50 LINK Output |
|---|---|---|---|
| 500 (0.05%) | $1.53 \times 10^{22}$ | 54.117 LINK | 0.27676 WETH |
| 3000 (0.3%) | $3.39 \times 10^{23}$ | 54.072 LINK | 0.27574 WETH |
| 10000 (1.0%) | $2.28 \times 10^{18}$ | 28.460 LINK | 0.04469 WETH |

* **Selected Tiers:** 500 and 3000. The 10000 tier was rejected due to insufficient liquidity (0.3 WETH yielded only 28.46 LINK compared to ~54.1 LINK in the other pools).
* **Tier Competition:** The 500 pool offered better buy execution at the latest block, whereas the 3000 pool offered superior sell execution 7 days prior.
* **Archive Depth:** Historical queries 7 days back were verified on Alchemy archive endpoints.
* **Oracle Feeds:** Chainlink returned 0.00557078 WETH/LINK, within 0.6%–0.7% of pool spot prices.

---

## Validation checks

At startup, the poller validates core immutables and halts immediately if any check fails:

| Check | Failure Condition Caught |
|---|---|
| Chain ID == 1 | RPC provider pointing to a testnet or incorrect chain |
| `getPool` != `0x0` | Invalid token pairing or non-existent pool tier |
| `pool.factory()` matches | Pool deployed by an unverified or rogue factory contract |
| `token0` / `token1` match | Transposed or incorrect token addresses |
| Fee and tick spacing match | Inconsistent Uniswap v3 fee tier configuration |
| Token symbols and decimals | Deviations from expected LINK / WETH (18 decimals each) |
| Chainlink description | Mismatched oracle aggregator pair |

Runtime consistency checks executed on every poll:

| Check | Handling |
|---|---|
| $\sqrt{P}$ agrees with $1.0001^{\text{tick}}$ | If inconsistent, marks `"price_check": "failed"`, preserves raw slot data, and omits the formatted price. |
| Multicall sub-call failure | Isolates failed sub-queries; unaffected pool metrics decode normally. |
| RPC connection error | Automatically masks credentials as `<API_KEY>` in error logs. |

---

## Compute Unit (CU) Budget

Based on Alchemy's free tier allowance of 30M compute units per month:

| Method | Base CU Cost |
|---|---|
| `eth_call` (Multicall3 batch) | 26 |
| `eth_getBlockByNumber` | 16 |
| `eth_blockNumber` | 10 |

Each poll consumes exactly: $10 + 16 + 26 = 52\text{ CU}$.

| Activity | Frequency | Monthly Spend |
|---|---|---|
| Regular Polling (5 min interval) | 8,640 polls / month | ~450,000 CU |
| 7-Day History Backfill | 2,016 blocks (one-off) | ~85,000 CU |
| Startup Preflight | Run once | ~676 CU |
| Test Suite / Fixture Runs | Replays local fixtures | Minimal |
| **Total Monthly Usage** | | **~0.54M CU (~1.8% of 30M limit)** |

---

## Troubleshooting

* **`Failed to build ckzg` during install:** Occurs when running on Python 3.15 or unindexed 32-bit versions without MSVC installed. Recreate `.venv` using Python 3.11 or 3.12 64-bit and re-run `pip install -r requirements.txt`.
* **`The term 'source' is not recognized` (PowerShell):** `source` is a bash built-in. Under Windows PowerShell, activate with `.\.venv\Scripts\Activate.ps1`.
* **Execution Policy Restriction:** If script execution is blocked in PowerShell, execute `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process` in your current terminal session.
* **`ModuleNotFoundError: No module named 'dotenv'` / `'web3'`:** The virtual environment is either inactive or packages failed to install. Activate `.venv` and verify installation with `pip list`.
* **`poll failed (attempt 1)`:** Temporary RPC communication glitch. The poller caches the last known state with `"rpc_status": "error"`, waits 60 seconds, and attempts one retry before resuming schedule.
* **HTTP 429 (Rate Limit):** The poller uses an exponential backoff schedule (2s, 4s, 8s). If limits persist, it shuts down cleanly and resumes from the newest stored block on restart.

---

## Limitations

* **RPC Trust:** State data is accepted directly from the RPC provider without light-client cryptographic proof verification.
* **Simulated vs. Realized Slippage:** Quoter output reflects current liquidity distribution; active execution may suffer from slippage or MEV sandwiching.
* **Discrete Sampling:** 5-minute sampling intervals will overlook short-lived arbitrage opportunities that resolve within seconds.
* **Concentrated Liquidity Representation:** Raw liquidity values are not directly comparable across different fee tiers due to varying tick boundaries.
* **Oracle Heartbeat:** The Chainlink LINK/ETH feed updates on deviation or heartbeat triggers and may lag real-time spot rates during low-volatility intervals.

---

## Security and Trust Assumptions

| Threat / Risk | Impact | Mitigation Strategy | Inherent Limitation |
|---|---|---|---|
| **Flash-Loan Pool Manipulation** | Artificially skewed spot prices and faulty winner recommendations | Suppresses pool quotes if spot price deviates > 5% from the Chainlink reference feed (`tracker/recommend.py`) | Micro-manipulations under the 5% threshold remain undetectable by oracle checks |
| **Execution Slippage & MEV** | Quoted swap values differ from realized returns | UI explicitly marks all values as simulated and non-guaranteed, referencing current block numbers | Read-only architecture cannot protect on-chain transactions |
| **Oracle Feed Degradation / Stale Feeds** | False positive/negative price anomalies | Heartbeat validation (`ORACLE_HEARTBEAT_LIMIT`), non-positive answer checks, and automatic fallback banners | Relies on Chainlink validator consensus |
| **RPC Interruption / Data Poisoning** | Inability to update state | Retry mechanism (60s backoff), fallback to cached state marked `"rpc_status": "error"`, startup sanity checks | Stale state served during prolonged outages |
| **Credential Leakage** | Compromised RPC quota | `.env` strictly git-ignored; regex filters strip API keys from client logs and error payloads | Local machine compromises remain out of scope |
| **File Lock Contention** | Concurrent read/write errors | Single-writer model (poller writes, server reads), atomic file swaps (`os.replace`), and retry read loops | Running multiple concurrent pollers will trigger write collisions |

---

## Bounty Claims

### 1. Oracle Feed (Main Bounty)
* **Description:** Integrates the Chainlink LINK/ETH mainnet aggregator (`0xDC530D9457755926550b59e8ECcdaE7624181557`) into the Multicall loop as an independent price benchmark.
* **Implementation Details:** Full heartbeat and sanity validation handling stale rounds, non-positive values, and extreme pool deviations (> 5%). The system displays an explicit warning banner ("Oracle unavailable: sanity check off") and maintains core quote comparison even if oracle feeds degrade.
* **Evidence:** `tracker/oracle.py`, `tracker/recommend.py`, `tests/test_oracle.py`, `tests/test_recommend.py`.

### 2. Functional Front End
* **Description:** End-to-end interactive dashboard presenting real-time quotes, actionable recommendations, 7-day rolling statistics, and historical price charts.
* **Implementation Details:** Live alert banners for stale cache reads, RPC failures, abnormal price movements, and missed polling cycles (> 12 minutes); responsive layout with dynamic DeFi glossary tooltips.
* **Evidence:** `web/index.html`, `web/app.js`, `web/glossary.json`, `web/sample_state.json`, `tracker/server.py`.

### 3. Advanced Testing (Hypothesis & Contract Testing)
* **Description:** Comprehensive property-based fuzzing and JSON Schema contract validation.
* **Implementation Details:** Hypothesis tests verifying square-root price math invariants (`tests/test_pricing.py`) and statistical sum consistency (`tests/test_stats.py`); strict schema validation against `docs/cache.schema.json`.
* **Evidence:** `tests/test_pricing.py`, `tests/test_stats.py`, `tests/test_contract.py`.

---

## Contribution Statement

### Member A: Gunyoung Kim
* **Module Ownership:** `tracker/config.py`, `tracker/abi.py`, `tracker/rpc.py`, `tracker/pricing.py`, `tracker/chain.py`, `tracker/store.py`, `tracker/stats.py`, `tracker/poller.py`, `scripts/preflight.py`, `scripts/record_fixture.py`, `tests/fakes.py`, `tests/fixtures/`, `tests/test_chain.py`, `tests/test_config.py`, `tests/test_fixture.py`, `tests/test_poller.py`, `tests/test_pricing.py`, `tests/test_rpc.py`, `tests/test_stats.py`, `tests/test_store.py`, `tests/test_live.py`, `docs/architecture.md`.
* **Key Deliverables:** Implemented contract discovery, custom ABI encoding/decoding, Multicall3 batching, Python `Fraction` exact price calculation, atomic JSON storage, rolling stats calculation, and chain replay test suites.

### Member B: Henry Frederick Niemann
* **Module Ownership:** `tracker/thresholds.py`, `tracker/oracle.py`, `tracker/recommend.py`, `tracker/server.py`, `web/index.html`, `web/app.js`, `web/glossary.json`, `web/sample_state.json`, `tests/test_oracle.py`, `tests/test_recommend.py`.
* **Key Deliverables:** Implemented Chainlink feed validation logic, recommendation evaluation engine, FastAPI asynchronous web service, responsive Bootstrap/JS dashboard, and automated error banner handling.

### Shared Deliverables
* Joint specification of `docs/cache_schema.md` and `docs/cache.schema.json`.
* Contract schema validation tests (`tests/test_contract.py`).
* Integration testing and repository documentation.

---

## Web Page / Server

The dashboard interface and API are powered by Member B's FastAPI service (`tracker/server.py`).

### Design Rules & Cache Contract
* **Unidirectional Data Flow:** The web server strictly reads from `data/cache.json` and performs zero write operations to storage.
* **On-Demand Rule Evaluation:** Recommendations, oracle evaluations, and price drift assessments are computed dynamically in memory upon each `GET /api/state` request.
* **Lock Resiliency:** The server checks file modification timestamps (`mtime`) before reading. If a read fails due to file contention, the previous valid memory state is returned with `"cache_status": "stale_read"`. If no cache exists, it serves `{"status": "no_data"}`.

### Endpoint: `GET /api/state`

Sample payload structure:

```json
{
  "status": "ready",
  "cache_status": "ok",
  "block": 26512518,
  "timestamp": 1795854359,
  "base_fee_wei": "41784525",
  "rpc_status": "ok",
  "pools": [
    {
      "fee": 500,
      "address": "0x5d4F3C6fA16908609BAC31Ff148Bd002AA6b8c83",
      "price_weth_per_link": 0.00511894,
      "quote_buy_link_out": "58605882194012019200",
      "quote_sell_weth_out": "255465192019201900",
      "liquidity": "15300000000000000000000"
    },
    {
      "fee": 3000,
      "address": "0xa6Cc3C2531FdaA6Ae1A3CA84c2855806728693e8",
      "price_weth_per_link": 0.00512140,
      "quote_buy_link_out": "58578120194012019200",
      "quote_sell_weth_out": "255406120192019200",
      "liquidity": "339000000000000000000000"
    }
  ],
  "oracle_status": {
    "price": 0.00557078,
    "updated_at": 1795835159,
    "status": "ok",
    "reason": null
  },
  "recommendations": {
    "buy": { "winner": "0.05%", "advantage_pct": 0.0474, "status": "ok", "reason": "Pool 0.05% gives 0.047% more" },
    "sell": { "winner": "0.05%", "advantage_pct": 0.0231, "status": "ok", "reason": "Pool 0.05% gives 0.023% more" }
  },
  "stats": {
    "sample_count": 2016,
    "buy_win_rate_500": 0.812,
    "buy_win_rate_3000": 0.188,
    "sell_win_rate_500": 0.745,
    "sell_win_rate_3000": 0.255
  }
}
```

---

## Sources

* [Uniswap v3 Ethereum Deployments](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments): Factory and token contract registries
* [`IUniswapV3PoolState.sol`](https://github.com/Uniswap/v3-core/blob/main/contracts/interfaces/pool/IUniswapV3PoolState.sol): Storage layout for `slot0` and `liquidity`
* [`IUniswapV3PoolImmutables.sol`](https://github.com/Uniswap/v3-core/blob/main/contracts/interfaces/pool/IUniswapV3PoolImmutables.sol): Interface for pool immutables (`factory`, `token0`, `token1`, `fee`, `tickSpacing`)
* [`IUniswapV3Factory.sol`](https://github.com/Uniswap/v3-core/blob/main/contracts/interfaces/IUniswapV3Factory.sol): Core factory interface for `getPool` lookup
* [Uniswap v3-periphery](https://github.com/Uniswap/v3-periphery): Specifications for `QuoterV2` return encodings
* [Multicall3](https://github.com/mds1/multicall): Contract specification for `aggregate3`