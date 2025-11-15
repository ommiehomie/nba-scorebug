// public/js/live.js
// ------------------------------------------------------------
// Live overlay script. This runs in live.html (the OBS overlay).
// It listens for "state" events from the server and updates the
// DOM + CSS variables in real time.
// ------------------------------------------------------------

/* global io */

const socket = io();
let state = null;

socket.on('connect', () => {
  console.log('[Live] Connected to server as', socket.id);
});

socket.on('state', (serverState) => {
  state = serverState;
  renderState();
});

// Format milliseconds -> "M:SS"
function formatMsToClock(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Format milliseconds -> integer seconds for shot clock
function formatMsToSeconds(ms) {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  return `${totalSeconds}`;
}

// Apply CSS variable overrides from state.cssVars
function applyCssVars(vars) {
  if (!vars) return;
  const root = document.documentElement;
  Object.entries(vars).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });
}

// Update overlay-root layout classes from state.layout
function applyLayout(layout) {
  const root = document.getElementById('overlay-root');
  if (!root || !layout) return;

  root.classList.remove('overlay--top', 'overlay--bottom');
  root.classList.remove('overlay--align-left', 'overlay--align-center', 'overlay--align-right');

  const vertical = layout.position === 'top' ? 'overlay--top' : 'overlay--bottom';
  const horizontal = layout.align === 'left'
    ? 'overlay--align-left'
    : layout.align === 'right'
      ? 'overlay--align-right'
      : 'overlay--align-center';

  root.classList.add(vertical, horizontal);
}

// Main render function
function renderState() {
  if (!state) return;

  applyCssVars(state.cssVars);
  applyLayout(state.layout);

  const away = state.away || {};
  const home = state.home || {};
  const game = state.game || {};
  const visibility = state.visibility || {};

  // DOM references
  const elAwayName = document.getElementById('away-name');
  const elAwayAbbr = document.getElementById('away-abbr');
  const elAwayLogo = document.getElementById('away-logo');
  const elAwayScore = document.getElementById('away-score');
  const elAwayBonus = document.getElementById('away-bonus');
  const elAwayFouls = document.getElementById('away-fouls');
  const elAwayTimeouts = document.getElementById('away-timeouts');
  const elAwayPoss = document.getElementById('away-possession');

  const elHomeName = document.getElementById('home-name');
  const elHomeAbbr = document.getElementById('home-abbr');
  const elHomeLogo = document.getElementById('home-logo');
  const elHomeScore = document.getElementById('home-score');
  const elHomeBonus = document.getElementById('home-bonus');
  const elHomeFouls = document.getElementById('home-fouls');
  const elHomeTimeouts = document.getElementById('home-timeouts');
  const elHomePoss = document.getElementById('home-possession');

  const elGameClock = document.getElementById('game-clock');
  const elShotClock = document.getElementById('shot-clock');
  const elPeriod = document.getElementById('period');
  const elGameDate = document.getElementById('game-date');

  // Away
  if (elAwayName) elAwayName.textContent = away.name || '';
  if (elAwayAbbr) elAwayAbbr.textContent = away.abbr || '';
  if (elAwayLogo) {
    if (away.logoUrl && visibility.showLogos !== false) {
      elAwayLogo.src = away.logoUrl;
    }
  }
  if (elAwayScore) elAwayScore.textContent = typeof away.score === 'number' ? away.score : 0;
  if (elAwayFouls) elAwayFouls.textContent = typeof away.fouls === 'number' ? away.fouls : 0;
  if (elAwayTimeouts) elAwayTimeouts.textContent = typeof away.timeouts === 'number' ? away.timeouts : 0;
  if (elAwayBonus) {
    if (away.bonus && visibility.showBonus !== false) {
      elAwayBonus.classList.remove('is-hidden');
    } else {
      elAwayBonus.classList.add('is-hidden');
    }
  }
  if (elAwayPoss) {
    const active = !!away.hasPossession && visibility.showPossession !== false;
    elAwayPoss.classList.toggle('is-active', active);
  }

  // Home
  if (elHomeName) elHomeName.textContent = home.name || '';
  if (elHomeAbbr) elHomeAbbr.textContent = home.abbr || '';
  if (elHomeLogo) {
    if (home.logoUrl && visibility.showLogos !== false) {
      elHomeLogo.src = home.logoUrl;
    }
  }
  if (elHomeScore) elHomeScore.textContent = typeof home.score === 'number' ? home.score : 0;
  if (elHomeFouls) elHomeFouls.textContent = typeof home.fouls === 'number' ? home.fouls : 0;
  if (elHomeTimeouts) elHomeTimeouts.textContent = typeof home.timeouts === 'number' ? home.timeouts : 0;
  if (elHomeBonus) {
    if (home.bonus && visibility.showBonus !== false) {
      elHomeBonus.classList.remove('is-hidden');
    } else {
      elHomeBonus.classList.add('is-hidden');
    }
  }
  if (elHomePoss) {
    const active = !!home.hasPossession && visibility.showPossession !== false;
    elHomePoss.classList.toggle('is-active', active);
  }

  // Game/shot clock & period
  if (elGameClock) {
    if (game.clockMode === 'custom') {
      elGameClock.textContent = game.clockCustomText || '';
    } else {
      elGameClock.textContent = formatMsToClock(game.gameClockMs || 0);
    }
  }
  if (elShotClock) {
    const shotText = formatMsToSeconds(game.shotClockMs || 0);
    elShotClock.textContent = shotText;
  }
  if (elPeriod) {
    elPeriod.textContent = game.period || '';
  }

  // Date / extra text line
  if (elGameDate) {
    elGameDate.textContent = game.dateString || '';
    const shouldShow = !!game.dateString && visibility.showDate !== false;
    elGameDate.classList.toggle('is-hidden', !shouldShow);
  }

  // Visibility toggles for entire sections
  // Shot clock block
  const shotClockBlock = document.querySelector('.scorebug__shotclock');
  if (shotClockBlock) {
    shotClockBlock.classList.toggle('is-hidden', visibility.showShotClock === false);
  }

  // Center panel
  const centerPanel = document.querySelector('.scorebug__center');
  if (centerPanel) {
    centerPanel.classList.toggle('is-hidden', visibility.showCenterPanel === false);
  }

  // Team footers (fouls & timeouts)
  const teamFooters = document.querySelectorAll('.scorebug__team-footer');
  teamFooters.forEach((footer) => {
    footer.classList.toggle('is-hidden', visibility.showFoulsTimeouts === false);
  });

  // Logo wraps
  const logoWraps = document.querySelectorAll('.scorebug__logo-wrap');
  logoWraps.forEach((wrap) => {
    wrap.classList.toggle('is-hidden', visibility.showLogos === false);
  });
}
