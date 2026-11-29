// web/app.js - Uniswap Live Tracker Dashboard Frontend

let glossary = {};

/**
 * Loads glossary definitions from glossary.json for interactive tooltips
 */
async function loadGlossary() {
    try {
        const res = await fetch('glossary.json');
        glossary = await res.json();
    } catch (e) {
        console.error('Failed to load glossary', e);
    }
}

/**
 * Fetches the current application state from the FastAPI server
 */
async function fetchState() {
    try {
        const res = await fetch('/api/state');
        if (!res.ok) {
            throw new Error(`HTTP error! status: ${res.status}`);
        }
        const state = await res.json();
        updateUI(state);
    } catch (e) {
        console.error('Failed to fetch state', e);
        const bannerCache = document.getElementById('banner-cache');
        if (bannerCache) {
            bannerCache.style.display = 'block';
            bannerCache.innerText = '⚠️ Error: Unable to contact backend server.';
        }
    }
}

/**
 * Helper to format win rates and advantages cleanly as percentages
 */
function formatPercent(val) {
    if (val === undefined || val === null || isNaN(val)) return '-';
    // If decimal (e.g. 0.852), convert to 85.2%. If already in percent (85.2), keep as is.
    const num = val > 1 ? val : val * 100;
    return num.toFixed(1) + '%';
}

/**
 * Updates the complete dashboard UI based on state returned by /api/state
 */
function updateUI(state) {
    const bannerCache = document.getElementById('banner-cache');

    // 1. Check for initialization or schema error states
    if (state.status === 'no_data') {
        if (bannerCache) {
            bannerCache.style.display = 'block';
            bannerCache.innerText = '⚠️ Waiting for first poll...';
        }
        return;
    } else if (state.status === 'unknown_schema_version') {
        if (bannerCache) {
            bannerCache.style.display = 'block';
            bannerCache.innerText = '⚠️ Error: Unknown cache schema version received.';
        }
        return;
    } else {
        if (bannerCache) bannerCache.style.display = 'none';
    }

    // 2. Timestamp & Stale Data Check (> 12 minutes / 2 missed polls)
    const timestampSec = state.timestamp || (Date.now() / 1000);
    const dateStr = new Date(timestampSec * 1000).toLocaleTimeString();
    const updateLabel = document.getElementById('update-label');
    if (updateLabel) updateLabel.innerText = `Last updated: ${dateStr}`;

    const nowSec = Date.now() / 1000;
    const ageMinutes = (nowSec - timestampSec) / 60;
    const bannerStale = document.getElementById('banner-stale');
    if (bannerStale) {
        bannerStale.style.display = (ageMinutes > 12) ? 'block' : 'none';
    }

    // 3. Oracle and RPC Status Banners
    const oracleStatus = state.oracle_status?.status;
    const bannerOracle = document.getElementById('banner-oracle');
    if (bannerOracle) {
        bannerOracle.style.display = (oracleStatus === 'stale' || oracleStatus === 'invalid') ? 'block' : 'none';
    }

    const bannerRpc = document.getElementById('banner-rpc');
    if (bannerRpc) {
        bannerRpc.style.display = (state.rpc_status === 'error') ? 'block' : 'none';
    }

    // 4. Render Pools Table and highlight winners
    let hasAbnormal = false;
    const tbody = document.getElementById('quotes-tbody');
    if (tbody && Array.isArray(state.pools)) {
        tbody.innerHTML = '';

        const recs = state.recommendations || {};
        const buyWinner = recs.buy?.winner;
        const sellWinner = recs.sell?.winner;

        state.pools.forEach(pool => {
            const row = document.createElement('tr');
            
            // Format fee to match recommend.py (500 -> '0.05%', 3000 -> '0.3%')
            const feeVal = pool.fee / 10000;
            const feePercent = `${feeVal}%`;

            if (pool.abnormal) hasAbnormal = true;

            // Normalize comparison for winner highlighting (handles '0.3%' vs '0.30%')
            const isBuyWinner = buyWinner && (buyWinner === feePercent || parseFloat(buyWinner) === feeVal);
            const isSellWinner = sellWinner && (sellWinner === feePercent || parseFloat(sellWinner) === feeVal);

            const buyClass = isBuyWinner ? 'winner-highlight' : '';
            const sellClass = isSellWinner ? 'winner-highlight' : '';

            row.innerHTML = `
                <td><strong>${feePercent}</strong></td>
                <td>${pool.price_weth_per_link ? pool.price_weth_per_link.toFixed(6) : '-'}</td>
                <td class="${buyClass}">${pool.quote_buy_link_out ? (parseFloat(pool.quote_buy_link_out) / 1e18).toFixed(4) : 'N/A'}</td>
                <td class="${sellClass}">${pool.quote_sell_weth_out ? (parseFloat(pool.quote_sell_weth_out) / 1e18).toFixed(4) : 'N/A'}</td>
                <td>${pool.liquidity ? parseFloat(pool.liquidity).toLocaleString() : '-'}</td>
            `;
            tbody.appendChild(row);
        });
    }

    const bannerAbnormal = document.getElementById('banner-abnormal');
    if (bannerAbnormal) {
        bannerAbnormal.style.display = hasAbnormal ? 'block' : 'none';
    }

    // 5. Recommendation Panels
    const recs = state.recommendations || {};
    const recBuyText = document.getElementById('rec-buy-text');
    if (recBuyText && recs.buy) {
        recBuyText.innerText = recs.buy.reason || recs.buy.status || 'No recommendation';
    }
    const recSellText = document.getElementById('rec-sell-text');
    if (recSellText && recs.sell) {
        recSellText.innerText = recs.sell.reason || recs.sell.status || 'No recommendation';
    }

    // 6. 7-Day Rolling Statistics Panel (Reconciled with Member A's Schema)
    if (state.stats) {
        renderStatsSection(state.stats);
    }
}

function renderStatsSection(stats) {
    const setElem = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.innerText = val;
    };

    if (!stats || !stats.snapshots || stats.snapshots === 0) {
        setElem('stats-window', 'Pending 7d backfill');
        setElem('stats-snapshots', '0');
        setElem('stats-buy-005-win', '-');
        setElem('stats-buy-03-win', '-');
        setElem('stats-buy-tie', '-');
        setElem('stats-buy-med-adv', '-');
        setElem('stats-sell-005-win', '-');
        setElem('stats-sell-03-win', '-');
        setElem('stats-sell-tie', '-');
        setElem('stats-sell-med-adv', '-');
        setElem('stats-drift', '-');
        return;
    }

    // Helper to format 0.8185 -> "81.85%"
    const fmtPct = (val) => {
        if (val === undefined || val === null || isNaN(val)) return '-';
        const num = val > 1 ? val : val * 100;
        return num.toFixed(2) + '%';
    };

    // 1. Window & Snapshot count
    setElem('stats-window', stats.window || '7-day window');
    setElem('stats-snapshots', Number(stats.snapshots).toLocaleString());

    // 2. Buy Direction Stats
    const buy = stats.buy || {};
    const buyWinRate = buy.win_rate || {};
    const buyWins = buy.wins || {};
    const buyCompared = buy.compared || stats.snapshots || 1;

    setElem('stats-buy-005-win', fmtPct(buyWinRate['500']));
    setElem('stats-buy-03-win', fmtPct(buyWinRate['3000']));
    
    // Tie rate calculated from wins.tie / compared
    const buyTieRate = buyWins.tie !== undefined ? (buyWins.tie / buyCompared) : null;
    setElem('stats-buy-tie', fmtPct(buyTieRate));
    setElem('stats-buy-med-adv', fmtPct(buy.median_advantage));

    // 3. Sell Direction Stats
    const sell = stats.sell || {};
    const sellWinRate = sell.win_rate || {};
    const sellWins = sell.wins || {};
    const sellCompared = sell.compared || stats.snapshots || 1;

    setElem('stats-sell-005-win', fmtPct(sellWinRate['500']));
    setElem('stats-sell-03-win', fmtPct(sellWinRate['3000']));
    
    // Tie rate calculated from wins.tie / compared
    const sellTieRate = sellWins.tie !== undefined ? (sellWins.tie / sellCompared) : null;
    setElem('stats-sell-tie', fmtPct(sellTieRate));
    setElem('stats-sell-med-adv', fmtPct(sell.median_advantage));

    // 4. Drift (schema defines drift as {threshold, compared, rate})
    const driftRate = stats.drift ? stats.drift.rate : null;
    setElem('stats-drift', fmtPct(driftRate));
}

/**
 * Event listener for interactive DeFi glossary tooltips
 */
document.body.addEventListener('mouseover', (e) => {
    if (e.target.classList.contains('tooltip-custom')) {
        const term = e.target.getAttribute('data-term');
        const desc = glossary[term] || 'No description found.';
        const glossaryEl = document.getElementById('glossary-section');
        if (glossaryEl) {
            glossaryEl.innerHTML = `<strong>${term.replace(/_/g, ' ').toUpperCase()}:</strong> ${desc}`;
        }
    }
});

// Initialize dashboard: Load glossary then poll API every 30 seconds
loadGlossary().then(() => {
    fetchState();
    setInterval(fetchState, 30000);
});
