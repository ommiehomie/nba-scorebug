// server.js
// ------------------------------------------------------------
// Simple Express + Socket.IO server for NBA-style scorebug.
// Run with:  node server.js
// Then open:
//   Control Panel: http://localhost:3000/control
//   Live Panel:    http://localhost:3000/live
// ------------------------------------------------------------

const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static files from /public
app.use(express.static(path.join(__dirname, 'public')));

// Simple routes for convenience
app.get('/', (req, res) => {
  res.redirect('/control');
});

app.get('/control', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'control.html'));
});

app.get('/live', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'live.html'));
});

// -------------------------------------------------------------------
// DEFAULT GAME STATE
// -------------------------------------------------------------------

let gameState = {
  layout: {
    position: 'bottom', // 'top' or 'bottom'
    align: 'center'     // 'left', 'center', 'right'
  },
  // Visibility toggles for everything
  visibility: {
    showLogos: true,
    showBonus: true,
    showPossession: true,
    showFoulsTimeouts: true,
    showShotClock: true,
    showCenterPanel: true,
    showDate: false
  },
  cssVars: {
    // SCALE & TYPOGRAPHY
    '--scorebug-scale': '1',
    '--scorebug-font-family': "'Roboto Condensed', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    '--scorebug-base-font-size': '16px',

    // BACKGROUND & BORDER
    '--scorebug-bg-gradient': 'linear-gradient(90deg, #111111, #222222)',
    '--scorebug-border-radius': '0.75rem',
    '--scorebug-border-color': 'rgba(255, 255, 255, 0.12)',
    '--scorebug-border-width': '1px',
    '--scorebug-padding-y': '0.4rem',
    '--scorebug-padding-x': '0.8rem',
    '--scorebug-gap': '0.6rem',

    // TEXT COLORS
    '--scorebug-text-color-primary': '#ffffff',
    '--scorebug-text-color-secondary': '#dadada',

    // ACCENT COLORS
    '--scorebug-accent-possession': '#ffeb3b',
    '--scorebug-accent-bonus': '#ff1744',
    '--scorebug-accent-clock': '#00e5ff',

    // TEAM PANEL GRADIENTS
    '--scorebug-team-away-bg-gradient': 'linear-gradient(90deg, #007a33, #00a94f)', // Celtics-like
    '--scorebug-team-home-bg-gradient': 'linear-gradient(90deg, #4a148c, #7b1fa2)', // Lakers-like

    // CENTER PANEL
    '--scorebug-clock-bg': '#000000',

    // LOGO STYLING
    '--scorebug-logo-width': '2.5rem',
    '--scorebug-logo-height': '2.5rem',
    '--scorebug-logo-border-radius': '0.4rem',
    '--scorebug-logo-padding': '0.15rem',
    '--scorebug-logo-margin-right': '0.5rem',

    // FONT SIZES
    '--scorebug-score-font-size': '2.2rem',
    '--scorebug-team-name-font-size': '0.9rem',
    '--scorebug-abbr-font-size': '0.75rem',
    '--scorebug-clock-font-size': '1.4rem',
    '--scorebug-shotclock-font-size': '1.1rem',
    '--scorebug-small-label-font-size': '0.7rem'
  },
  away: {
    name: 'Boston Celtics',
    abbr: 'BOS',
    logoUrl: 'https://a.espncdn.com/i/teamlogos/nba/500/bos.png',
    primaryColor: '#007a33',
    secondaryColor: '#ffffff',
    score: 98,
    fouls: 3,
    timeouts: 2,
    bonus: false,
    hasPossession: false
  },
  home: {
    name: 'Los Angeles Lakers',
    abbr: 'LAL',
    logoUrl: 'https://a.espncdn.com/i/teamlogos/nba/500/lal.png',
    primaryColor: '#552583',
    secondaryColor: '#fdb927',
    score: 102,
    fouls: 2,
    timeouts: 3,
    bonus: true,
    hasPossession: true
  },
  game: {
    period: 'Q4',
    gameClockMs: 2 * 60 * 1000 + 15 * 1000, // 2:15 left
    gameClockRunning: false,
    shotClockMs: 14 * 1000,
    shotClockRunning: false,
    shotClockMaxMs: 24 * 1000,
    // Date + clock display mode
    dateString: 'Jan 01, 2025',
    clockMode: 'timer',      // 'timer' or 'custom'
    clockCustomText: ''      // Shown when clockMode === 'custom'
  }
};

// -------------------------------------------------------------------
// HELPER: Deep merge (for partial updates from control panel)
// -------------------------------------------------------------------
function mergeDeep(target, source) {
  if (typeof source !== 'object' || source === null) return target;

  for (const key of Object.keys(source)) {
    const srcVal = source[key];
    const tgtVal = target[key];

    if (Array.isArray(srcVal)) {
      target[key] = srcVal.slice();
    } else if (typeof srcVal === 'object' && srcVal !== null) {
      if (typeof tgtVal !== 'object' || tgtVal === null) {
        target[key] = {};
      }
      mergeDeep(target[key], srcVal);
    } else {
      target[key] = srcVal;
    }
  }
  return target;
}

// -------------------------------------------------------------------
// CLOCK TICKER (server-side timer)
// -------------------------------------------------------------------
let lastTick = Date.now();

setInterval(() => {
  const now = Date.now();
  const dt = now - lastTick;
  lastTick = now;

  let changed = false;
  const g = gameState.game;

  // Game clock
  if (g.gameClockRunning && g.gameClockMs > 0) {
    g.gameClockMs = Math.max(0, g.gameClockMs - dt);
    if (g.gameClockMs === 0) {
      g.gameClockRunning = false;
    }
    changed = true;
  }

  // Shot clock
  if (g.shotClockRunning && g.shotClockMs > 0) {
    g.shotClockMs = Math.max(0, g.shotClockMs - dt);
    if (g.shotClockMs === 0) {
      g.shotClockRunning = false;
    }
    changed = true;
  }

  if (changed) {
    io.emit('state', gameState);
  }
}, 100);

// -------------------------------------------------------------------
// SOCKET.IO HANDLERS
// -------------------------------------------------------------------
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // Send current state immediately to any connecting client
  socket.emit('state', gameState);

  // Control panel sends partial updates here
  socket.on('updateState', (partial) => {
    try {
      mergeDeep(gameState, partial);
      io.emit('state', gameState);
    } catch (err) {
      console.error('Error merging state:', err);
    }
  });

  // Control panel sends clock commands (start/stop/reset/set)
  socket.on('clockCommand', (cmd) => {
    const g = gameState.game;
    const type = cmd.type; // 'game' or 'shot'
    const action = cmd.action;

    if (!['game', 'shot'].includes(type)) return;

    if (type === 'game') {
      if (action === 'start') {
        g.gameClockRunning = true;
      } else if (action === 'stop') {
        g.gameClockRunning = false;
      } else if (action === 'reset') {
        g.gameClockMs = typeof cmd.valueMs === 'number'
          ? cmd.valueMs
          : 12 * 60 * 1000;
        g.gameClockRunning = false;
      } else if (action === 'set' && typeof cmd.valueMs === 'number') {
        g.gameClockMs = cmd.valueMs;
        g.gameClockRunning = false;
      }
    } else if (type === 'shot') {
      if (action === 'start') {
        g.shotClockRunning = true;
      } else if (action === 'stop') {
        g.shotClockRunning = false;
      } else if (action === 'reset') {
        g.shotClockMs = g.shotClockMaxMs;
        g.shotClockRunning = false;
      } else if (action === 'set' && typeof cmd.valueMs === 'number') {
        g.shotClockMs = cmd.valueMs;
        g.shotClockRunning = false;
      } else if (action === 'setMax' && typeof cmd.valueMs === 'number') {
        g.shotClockMaxMs = cmd.valueMs;
      }
    }

    io.emit('state', gameState);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// -------------------------------------------------------------------
// START SERVER
// -------------------------------------------------------------------
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  const localUrlControl = `http://localhost:${PORT}/control`;
  const localUrlLive = `http://localhost:${PORT}/live`;

  console.log('--------------------------------------------------');
  console.log('NBA Scorebug Overlay Server is running.');
  console.log('');
  console.log('Control Panel:', localUrlControl);
  console.log('Live Panel:   ', localUrlLive);

  const lanIp = getLocalIp();
  if (lanIp) {
    console.log('');
    console.log('On your network (same Wi-Fi/LAN):');
    console.log(`  Control Panel: http://${lanIp}:${PORT}/control`);
    console.log(`  Live Panel:    http://${lanIp}:${PORT}/live`);
    console.log('  (Use these in OBS or on phones/tablets.)');
  }
  console.log('--------------------------------------------------');
});

// Helper to find LAN IP for convenience
function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}
