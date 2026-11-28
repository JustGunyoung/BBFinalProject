Uniswap Live Tracker (LINK/WETH)

BoilerBlockchain Final Project

A Python tracker for the LINK/WETH pair on Uniswap v3 (Ethereum mainnet). Every 5 minutes it reads two fee-tier pools, asks the Uniswap quoter what a fixed buy and a fixed sell would return in each pool, and records the Chainlink LINK/ETH answer next to them. It keeps 7 days of history and computes how often each pool gave the better quote.

It is read-only. It only makes view calls, holds no wallet or signing key, and cannot trade.

What it claims and doesn't claim

It claims: "For this trade size, pool A gives you more tokens than pool B right now. Over the last 7 days, A was better X% of the time."

It doesn't claim: "Buy now" or "sell now." Whether to trade at all depends on future prices, which on-chain data can't predict.

A quote is not a guaranteed price. It can change before a trade executes.

Setup (Windows)

You need 64-bit Windows and a free API key from an Ethereum RPC provider such as Alchemy. No funds or wallet are needed. You don't need to install Python first.

From the project folder, run:

powershell -ExecutionPolicy Bypass -File .\setup.ps1


The script:

Looks for a 64-bit Python 3.11, 3.12, or 3.14. If there isn't one, it downloads the official installer from python.org, checks it against the SHA-256 checksum python.org publishes, and installs it for your user only. Other Python versions stay installed, and it doesn't change PATH or which Python opens .py files.

Builds .venv and installs requirements.txt into it. If an existing .venv was built with a different Python, it deletes and rebuilds it.

Creates .env from .env.example if you don't have one yet.

You can rerun it at any time. It keeps a .venv that is already correct.

Note on Python versions: web3 depends on ckzg, a C library whose prebuilt Windows packages cover 64-bit Python 3.9 through 3.14. On newer, pre-release (such as Python 3.15), or 32-bit Python versions, pip tries to compile ckzg from source and fails unless a Microsoft Visual C++ Build Tools compiler is installed.

Then open .env and paste your key after API_KEY=. To use Infura, set RPC_BASE_URL=https://mainnet.infura.io/v3/. .env is ignored by git. Never commit a real key.

Setup (macOS / Linux)

You need Python 3.11, 3.12, or 3.14 (or another version that has a prebuilt ckzg package for your platform).

python3.12 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env


Then paste your key after API_KEY= in .env. In the commands below, use .venv/bin/python where the Windows examples say .venv\Scripts\python.

Run

All commands run from the project folder.

1. Pre-flight (optional, about 676 CU)

.venv\Scripts\python scripts\preflight.py


Runs four checks against the real chain and prints which values to put in tracker/config.py: fee tiers by liquidity, archive depth (7 days back), the quoter at the latest and a past block, and the Chainlink feed. It exits non-zero if a check fails.

2. Poller

.venv\Scripts\python -m tracker.poller


Flag

What it does

(none)

Catch up on missing history, then poll forever.

--once

Take one snapshot at the latest block, write data/cache.json, exit. No catch-up.

--backfill

Catch up on history only, write data/cache.json from the newest stored snapshot, exit.

--days N

Days of history to keep and use for statistics (default 7).

The poll interval comes from the POLL_INTERVAL environment variable (seconds, default 300). For the demo, use 60:

$env:POLL_INTERVAL = "60"; .venv\Scripts\python -m tracker.poller


On macOS/Linux: POLL_INTERVAL=60 .venv/bin/python -m tracker.poller. You can also put it in .env. Press Ctrl+C to stop.

The poller writes two files in data/ (ignored by git):

File

Content

data/history.jsonl

One snapshot per line, appended after every poll.

data/cache.json

The newest snapshot plus the 7-day stats. Replaced atomically after every poll.

The formats are in docs/cache_schema.md. The data flow and the poller's internals are in docs/architecture.md.

3. Web Dashboard and Server

Start the FastAPI server to host the interactive dashboard and API:

.venv\Scripts\python -m uvicorn tracker.server:app --reload --port 8000


On macOS/Linux:

.venv/bin/uvicorn tracker.server:app --reload --port 8000


Open http://localhost:8000 in your browser. The page displays:

Real-time quote table comparing both fee tiers (0.05% and 0.3%).

Live recommendation banners highlighting the best pool for buying and selling.

7-day performance statistics (win rates, median advantages, and pool drift).

Price chart comparing pool rates against the Chainlink oracle.

Interactive DeFi glossary tooltips.

4. Running Both Together (Full Integration)

Terminal 1: Run the background chain poller (.venv\Scripts\python -m tracker.poller).

Terminal 2: Run the web application server (.venv\Scripts\python -m uvicorn tracker.server:app --reload --port 8000).

Open http://localhost:8000. The frontend polls /api/state every 30 seconds and automatically updates as new on-chain snapshots arrive.

History Seed

A 7-day backfill is 2,016 snapshots. One member runs it once and shares the result, so the other doesn't spend the compute units again. The poller looks for the seed at data/history_seed.jsonl. data/ is ignored by git, so the seed is shared outside the repo:

The member who ran the backfill shares data/history.jsonl (for example as a GitHub release asset or on a shared drive), renamed to history_seed.jsonl.

The other member puts it in data/.

On first start, if data/history.jsonl does not exist, the poller copies the seed to it. Then it fills only the gap between the seed and now.

If data/history.jsonl already exists, the seed is ignored.

Tests

.venv\Scripts\python -m pytest -v -m "not live"


All tests run offline and need no API key:

Replay tests against real chain data use recorded fixtures in tests/fixtures/block_26512518.json (26 recorded RPC calls).

Unit tests use synthetic simulated chains in tests/fakes.py.

Schema contract tests in tests/test_contract.py ensure that both the poller's cache output and the frontend's mock states strictly adhere to docs/cache.schema.json.

To run specific modules:

# Backend tests
pytest tests/test_chain.py tests/test_config.py tests/test_fixture.py tests/test_poller.py tests/test_pricing.py tests/test_rpc.py tests/test_stats.py tests/test_store.py -v

# Frontend tests
pytest tests/test_oracle.py tests/test_recommend.py -v

# Contract Schema test
pytest tests/test_contract.py -v


One test, tests/test_live.py, calls the live Ethereum mainnet. It runs only when API_KEY is set in the environment and -m live is targeted:

pytest -m live -v


To record a new fixture (requires a key in .env, makes about 26 RPC calls):

.venv\Scripts\python scripts\record_fixture.py            # latest block
.venv\Scripts\python scripts\record_fixture.py --block N  # specific block


What it reads

Input

Value

Network

Ethereum mainnet (chain ID 1)

UniswapV3Factory

0x1F98431c8aD98523631AE4a59f267346ea31F984

QuoterV2

0x61fFE014bA17989E743c5F6cB21bF9697530B21e

Multicall3

0xcA11bde05977b3631167028862bE2a173976CA11

LINK (token0)

0x514910771AF9Ca656af840dff83E8264EcF986CA

WETH (token1)

0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2

Chainlink LINK/ETH

0xDC530D9457755926550b59e8ECcdaE7624181557 (18 decimals)

Fee tiers

500 (0.05%) and 3000 (0.3%)

500 pool

0x5d4F3C6fA16908609BAC31Ff148Bd002AA6b8c83

3000 pool

0xa6Cc3C2531FdaA6Ae1A3CA84c2855806728693e8

Buy size

0.3 WETH in (3 * 10**17 wei), LINK out

Sell size

50 LINK in (50 * 10**18 raw), WETH out

Block

Latest block at poll time, pinned for every read of that snapshot

The pool addresses are not hardcoded. The poller gets them from factory.getPool(LINK, WETH, fee) at startup.

Pre-flight results

Run at block 26,512,506 (Nov 28, 2026).

Fee tier

Pool liquidity

Buy 0.3 WETH gives

Sell 50 LINK gives

500

1.53e22

54.117 LINK

0.27676 WETH

3000

3.39e23

54.072 LINK

0.27574 WETH

10000

2.28e18

28.46 LINK

0.04469 WETH

Tiers chosen: 500 and 3000. The 10000 pool is far too shallow: 0.3 WETH bought only 28.46 LINK there, against about 54.1 in the other two.

The two tiers compete. The 500 pool is better at the latest block. Seven days earlier the 3000 pool narrowly won the sell (0.255465 vs 0.255406 WETH).

Archive reads: 7 days back works on Alchemy.

Chainlink LINK/ETH: description LINK / ETH, 18 decimals, answer 0.00557078 WETH per LINK, last updated 317.6 minutes before the latest block. The heartbeat is long, so a stale limit has to be generous. Pool prices were within 0.6 to 0.7% of the answer.

Validation checks

At startup, for each pool, the tracker stops with a specific error if any of these fail:

Check

What it catches

Chain ID is 1

An RPC URL for the wrong network

getPool is not the zero address

A wrong token or fee tier, or a pool that doesn't exist

pool.factory() is the Uniswap factory

A pool that didn't come from the expected factory

token0 and token1 are LINK and WETH

Wrong token inputs

Fee matches the tier, and tick spacing matches (10 for 500, 60 for 3000)

Mismatched fee settings

Symbols are LINK and WETH, both with 18 decimals

Wrong assumptions about the tokens, which would skew the price

Chainlink description is LINK / ETH and decimals are 18

The wrong feed

One more check runs on every snapshot, not only at startup:

Check

What it catches

Price from sqrtPriceX96 agrees with 1.0001^tick

Mistakes in the price formula or inconsistent data

If this one fails, the tracker does not stop. It marks that pool "price_check": "failed" in the snapshot, keeps the raw values, and leaves the price empty. If slot0 itself fails, the pool is marked "missing". A failed sub-call inside the Multicall blanks only that value; the rest of the snapshot still decodes.

If an RPC request fails, the error message has the API key replaced with <API_KEY>, because these errors can quote the full URL.

Compute unit (CU) budget

Alchemy's free plan gives 30M CU per month. The costs below are the values in tracker/config.py (CU_COSTS), and the poller logs the CU each poll spends.

Request

CU

eth_call

26

eth_getBlockByNumber

16

eth_blockNumber

10

One poll is eth_blockNumber + eth_getBlockByNumber + one Multicall3 eth_call. That is 10 + 16 + 26 = 52 CU, no matter how many pools or quotes it contains.

Item

Count

CU

Polling every 5 minutes (8,640 polls per month)

8,640 x 52

about 450K per month

7-day backfill, run once

2,016 x 42 (block + Multicall)

about 85K

Catch-up after a restart

only the missing snapshots

small

Pre-flight

one run

about 676

Fixture recording

26 calls

small

Total monthly spend



~0.60M CU (< 2.0% of 30M quota)

For comparison, the Milestone 6 script cost about 390 CU per run, for one pool. Polled every minute, that would be about 17M CU per month.

Troubleshooting

Failed to build ckzg during install: pip ran on a Python version that ckzg has no prebuilt wheel for (such as Python 3.15 experimental). Run setup.ps1 or install Python 3.11 or 3.12 64-bit, create a fresh .venv, and rerun pip install -r requirements.txt.

The term 'source' is not recognized (Windows PowerShell): source is a bash command. On PowerShell, run .\.venv\Scripts\Activate.ps1.

PowerShell Execution Policy Error: If script execution is restricted, run Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process in your PowerShell window, then activate again.

ModuleNotFoundError: No module named 'dotenv' (or 'web3'): .venv is missing packages. Ensure your virtual environment is active before running pip install -r requirements.txt.

Missing API key: open .env and paste your key after API_KEY=: .env doesn't exist or API_KEY is empty.

The poller exits with a message like expected chain 1 ... or unexpected pair ...: a startup validation check failed (see the table above).

poll failed (attempt 1) in the log: a poll could not read the chain. The poller writes the last good snapshot to cache.json with "rpc_status": "error", waits 60 seconds, and retries once.

HTTP 429 (too many requests): during catch-up, the poller backs off 2, 4, and 8 seconds and retries the block. If it still fails, it exits cleanly; rerunning resumes from the last stored block.

A broken last line in history.jsonl: a crash can leave a half-written line. It is safely skipped on read.

Archive errors during catch-up: the RPC provider cannot serve blocks that far back. Use a smaller --days parameter.

Limitations

Trust in the RPC provider: the tracker believes what the provider returns. It doesn't verify state with proofs.

Quotes are not executed trades: the price can move, or be sandwiched, before a trade lands.

Snapshots, not a stream: 5-minute snapshots miss gaps that arbitrage closes within a few blocks. The statistics describe typical differences, not every opportunity.

Two tiers only: one pair, two fee tiers, Uniswap v3 only. The 10000 tier is too thin to compare fairly.

Concentrated liquidity: the liquidity value is only roughly comparable between tiers. The comparison uses the quotes instead.

Long Chainlink heartbeat: the LINK/ETH feed can be hours old and still valid, so it is only a rough sanity check on pool prices.

Security and Trust Assumptions

Threat / Risk

Impact

Mitigation Strategy

Inherent Limitation

Pool Price Manipulation (Flash loans)

Distorted pool prices leading to misleading winner quotes

Quotes are hidden if pool spot price deviates > 5% from Chainlink reference (tracker/recommend.py)

Smaller manipulations (< 5%) within a block can pass through

Execution Slippage / Frontrunning

Quoted returns differ from actual trade execution

Explicit "Not a guaranteed price" banner and block timestamps displayed on every UI recommendation

Read-only tracker cannot modify trade execution or prevent MEV

Oracle Feed Stagnation / Failure

Outdated or invalid reference price

Stale heartbeat checking (ORACLE_HEARTBEAT_LIMIT), negative/zero answer detection, non-blocking warning banners

Relies on decentralized Chainlink validator network

RPC Provider Outages / Errors

Failure to obtain live snapshot

Double-try backoff (60s retry), serving last known good cache with rpc_status: error

Stale data served until RPC restores

API Key Exposure

Quota exhaustion by third parties

.env strictly added to .gitignore, API keys redacted from RpcError logs, client only calls local API

None

Concurrent File Contention

Corrupted cache reads

One-writer architecture (poller writes, server reads), atomic tempfile renaming via os.replace with retry backoff

Only one poller instance should target data/ at a time

Bounty Claims

1. Oracle Feed (Main Bounty)

What: Integrates the Chainlink LINK/ETH mainnet feed (0xDC530D9457755926550b59e8ECcdaE7624181557) into the Multicall loop as an independent sanity check on pool prices.

Beyond the Core: Full validation against stale heartbeats, invalid rounds, non-positive answers, and pool price deviations exceeding 5%. Graceful degradation displays pool quotes with an informational warning banner ("Oracle unavailable: sanity check off") if the oracle is down or unreadable.

Evidence Files: tracker/oracle.py, tracker/recommend.py, tests/test_oracle.py, tests/test_recommend.py.

2. Functional Front End

What: Complete user flow from live quotes to live recommendations, 7-day rolling statistics, historical price charts, and an interactive DeFi glossary.

Beyond the Core: Real-time banner alerts for RPC disconnects, stale cache reads, abnormal pool prices, and quote unavailability; warning when data is older than 12 minutes (two missed polls); fully responsive Bootstrap layout.

Evidence Files: web/index.html, web/app.js, web/glossary.json, web/sample_state.json, tracker/server.py.

3. Advanced Testing (Hypothesis & Contract Testing)

What: Property-based testing with Hypothesis fuzzing price conversions (tests/test_pricing.py) and win-rate sum invariant testing (tests/test_stats.py).

Beyond the Core: Offline testing architecture using recorded fixtures (tests/fixtures/block_26512518.json) and schema contract enforcement against docs/cache.schema.json.

Evidence Files: tests/test_pricing.py, tests/test_stats.py, tests/test_contract.py.

Contribution Statement

Gunyoung Kim

Owned Modules: tracker/config.py, tracker/abi.py, tracker/rpc.py, tracker/pricing.py, tracker/chain.py, tracker/store.py, tracker/stats.py, tracker/poller.py, scripts/preflight.py, scripts/record_fixture.py, tests/fakes.py, tests/fixtures/, tests/test_chain.py, tests/test_config.py, tests/test_fixture.py, tests/test_poller.py, tests/test_pricing.py, tests/test_rpc.py, tests/test_stats.py, tests/test_store.py, tests/test_live.py, docs/architecture.md.

Primary Contributions: On-chain contract discovery and validation, Multicall3 batching architecture, backfill catch-up loop, exact pricing math with Fraction, and 7-day rolling statistics calculation.

Henry Frederick Niemann

Owned Modules: tracker/thresholds.py, tracker/oracle.py, tracker/recommend.py, tracker/server.py, web/index.html, web/app.js, web/glossary.json, web/sample_state.json, tests/test_oracle.py, tests/test_recommend.py.

Primary Contributions: Chainlink oracle interpretation engine, recommendation calculation rules, FastAPI server with fault-tolerant cache reading, interactive frontend dashboard with automated banners, and test suites for oracle and recommendation logic.

Shared Collaboration

Definition of docs/cache_schema.md and docs/cache.schema.json.

Contract validation test suite (tests/test_contract.py).

Final system integration, live end-to-end testing, and presentation preparation.

Web Page / Server

The dashboard frontend and backend API are hosted by a FastAPI service (tracker/server.py).

Architecture & Cache Contract

Read-Only Server: The server only reads data/cache.json and never writes back.

Interpretation on Request: Judgments (oracle status ok/stale/invalid, abnormal price flags, and winner recommendations) are computed on each GET /api/state request in memory and never written to disk.

Fault-Tolerant Cache: The server re-reads data/cache.json only when its modified timestamp (mtime) changes. If reading fails (due to a Windows file lock or mid-write state), the server continues serving the last good in-memory snapshot with "cache_status": "stale_read". If no data exists yet, it returns {"status": "no_data"} and the frontend displays "Waiting for first poll."

API Endpoint: GET /api/state

Returns the complete system state as JSON:

{
  "status": "ready",
  "cache_status": "ok",
  "block": 26512518,
  "timestamp": 1795854359,
  "base_fee_wei": "41784525",
  "rpc_status": "ok",
  "pools": [ ... ],
  "oracle_status": { "price": 0.00557078, "updated_at": 1795835159, "status": "ok", "reason": null },
  "recommendations": { "buy": { ... }, "sell": { ... } },
  "stats": { ... }
}


Frontend Features (web/)

Quotes Table: Displays current price, liquidity, buy output (LINK received for 0.3 WETH), and sell output (WETH received for 50 LINK) for both the 0.05% and 0.3% pools. The winning quote in each direction is highlighted in green.

Recommendation Panel: Gives plain-language comparative guidance (e.g., "Pool 0.05% gives 0.085% more" or "About the same").

7-Day Statistics Panel: Shows win rates, median advantages, and pool price drift percentage over the 7-day window.

Price Chart: Built with Chart.js, rendering pool prices alongside the Chainlink oracle reference line.

DeFi Glossary Tooltips: Hovering over underlined terms (fee tier, liquidity, price impact, slippage, quote, oracle, impermanent loss, tick) loads definitions dynamically from web/glossary.json.

Dynamic Banners: Warning banners appear for:

Oracle unavailable: sanity check off (if Chainlink is stale or invalid)

RPC error, showing last known prices (if a poll fails)

Price looks abnormal (if a pool price deviates > 5% from Chainlink)

Data may be out of date (if data is older than 12 minutes / two missed polls)

Sources

Uniswap v3 Ethereum deployments: factory and WETH addresses

IUniswapV3PoolState.sol: slot0 and liquidity

IUniswapV3PoolImmutables.sol: factory, token0, token1, fee, tickSpacing

IUniswapV3Factory.sol: getPool

Uniswap v3-periphery: QuoterV2

Multicall3: aggregate3