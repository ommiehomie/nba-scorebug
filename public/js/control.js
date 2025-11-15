// public/js/control.js
// ------------------------------------------------------------
// Control panel script. This runs in control.html.
// It:
//   - Connects to the server via Socket.IO
//   - Receives the current game state and syncs all inputs
//   - Sends partial updates back to the server (updateState)
//   - Sends clock commands (start/stop/reset/set)
//   - Provides gradient color pickers, visibility toggles,
//     rem-based sliders, local logo uploads, export/import.
// ------------------------------------------------------------

/* global io */

const socket = io();
let state = null;

// Convenience: update status text at bottom
function setStatus(text) {
  const el = document.getElementById('status-bar');
  if (el) el.textContent = text;
}

socket.on('connect', () => {
  setStatus(`Connected to server as ${socket.id}`);
});

socket.on('disconnect', () => {
  setStatus('Disconnected from server...');
});

// Receive full state anytime it changes
socket.on('state', (serverState) => {
  state = serverState;
  syncFormFromState();
});

// Send partial update to server
function sendStatePatch(patch) {
  socket.emit('updateState', patch);
}

// Send clock command to server
function sendClockCommand(command) {
  socket.emit('clockCommand', command);
}

// Utility: parse "MM:SS" -> ms
function parseClockInputToMs(str) {
  if (!str) return 0;
  const parts = str.split(':');
  if (parts.length !== 2) return 0;
  const m = parseInt(parts[0], 10) || 0;
  const s = parseInt(parts[1], 10) || 0;
  return (m * 60 + s) * 1000;
}

// Format ms -> "MM:SS"
function formatMsToInput(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Sync input values from state so the control panel always reflects
// the current canonical state on the server.
function syncFormFromState() {
  if (!state) return;

  const away = state.away || {};
  const home = state.home || {};
  const game = state.game || {};
  const layout = state.layout || {};
  const cssVars = state.cssVars || {};
  const visibility = state.visibility || {};

  // Away inputs
  setValue('away-name', away.name);
  setValue('away-abbr', away.abbr);
  setValue('away-logo', away.logoUrl);
  setValue('away-score', away.score);
  setValue('away-fouls', away.fouls);
  setValue('away-timeouts', away.timeouts);
  setCheckbox('away-bonus', !!away.bonus);

  // Home inputs
  setValue('home-name', home.name);
  setValue('home-abbr', home.abbr);
  setValue('home-logo', home.logoUrl);
  setValue('home-score', home.score);
  setValue('home-fouls', home.fouls);
  setValue('home-timeouts', home.timeouts);
  setCheckbox('home-bonus', !!home.bonus);

  // Possession radios
  const awayPossRadio = document.getElementById('away-possession-radio');
  const homePossRadio = document.getElementById('home-possession-radio');
  if (awayPossRadio && homePossRadio) {
    if (away.hasPossession) {
      awayPossRadio.checked = true;
      homePossRadio.checked = false;
    } else if (home.hasPossession) {
      homePossRadio.checked = true;
      awayPossRadio.checked = false;
    } else {
      awayPossRadio.checked = false;
      homePossRadio.checked = false;
    }
  }

  // Game info & clocks
  setValue('period', game.period);
  setValue('game-clock-input', formatMsToInput(game.gameClockMs || 0));
  setValue('shot-clock-input', Math.round((game.shotClockMs || 0) / 1000));
  setValue('shot-clock-max-input', Math.round((game.shotClockMaxMs || 0) / 1000));
  setValue('game-date-input', game.dateString);
  setSelect('clock-mode', game.clockMode || 'timer');
  setValue('clock-custom-input', game.clockCustomText);

  // Layout
  setSelect('layout-position', layout.position || 'bottom');
  setSelect('layout-align', layout.align || 'center');

  const scaleStr = cssVars['--scorebug-scale'] || '1';
  const scaleNumber = parseFloat(scaleStr);
  const scaleSlider = document.getElementById('css-scale');
  const scaleValueLabel = document.getElementById('css-scale-value');
  if (scaleSlider && !isNaN(scaleNumber)) {
    scaleSlider.value = scaleNumber.toString();
  }
  if (scaleValueLabel && !isNaN(scaleNumber)) {
    scaleValueLabel.textContent = scaleNumber.toFixed(2);
  }

  // CSS vars - fonts & colors
  setSelect('css-font-family', cssVars['--scorebug-font-family']);
  setValue('css-base-font-size', cssVars['--scorebug-base-font-size']);
  setColor('css-text-primary', cssVars['--scorebug-text-color-primary']);
  setColor('css-text-secondary', cssVars['--scorebug-text-color-secondary']);
  setColor('css-accent-possession', cssVars['--scorebug-accent-possession']);
  setColor('css-accent-bonus', cssVars['--scorebug-accent-bonus']);
  setColor('css-accent-clock', cssVars['--scorebug-accent-clock']);

  setValue('css-bg-gradient', cssVars['--scorebug-bg-gradient']);
  setValue('css-away-gradient', cssVars['--scorebug-team-away-bg-gradient']);
  setValue('css-home-gradient', cssVars['--scorebug-team-home-bg-gradient']);
  setValue('css-clock-bg', cssVars['--scorebug-clock-bg']);

  setValue('css-border-radius', cssVars['--scorebug-border-radius']);
  setValue('css-padding-x', cssVars['--scorebug-padding-x']);
  setValue('css-padding-y', cssVars['--scorebug-padding-y']);

  setValue('css-logo-width', cssVars['--scorebug-logo-width']);
  setValue('css-logo-height', cssVars['--scorebug-logo-height']);
  setValue('css-logo-radius', cssVars['--scorebug-logo-border-radius']);

  setValue('css-score-font-size', cssVars['--scorebug-score-font-size']);
  setValue('css-team-name-font-size', cssVars['--scorebug-team-name-font-size']);

  // Visibility toggles
  setCheckbox('toggle-logos', visibility.showLogos !== false);
  setCheckbox('toggle-possession', visibility.showPossession !== false);
  setCheckbox('toggle-bonus', visibility.showBonus !== false);
  setCheckbox('toggle-fouls-to', visibility.showFoulsTimeouts !== false);
  setCheckbox('toggle-shotclock', visibility.showShotClock !== false);
  setCheckbox('toggle-center', visibility.showCenterPanel !== false);
  setCheckbox('toggle-date', visibility.showDate !== false);
  setCheckbox('game-date-toggle', visibility.showDate !== false);

  // Rem sliders: parse numeric part from CSS vars
  syncRemSliderFromVar(
    'css-border-radius-slider',
    'css-border-radius-value',
    cssVars['--scorebug-border-radius'],
    0.2,
    2,
    0.05
  );
  syncRemSliderFromVar(
    'css-logo-size-slider',
    'css-logo-size-value',
    cssVars['--scorebug-logo-width'],
    1.5,
    4,
    0.1
  );
  syncRemSliderFromVar(
    'css-score-font-size-slider',
    'css-score-font-size-value',
    cssVars['--scorebug-score-font-size'],
    1.2,
    3.5,
    0.05
  );
  syncRemSliderFromVar(
    'css-team-name-font-size-slider',
    'css-team-name-font-size-value',
    cssVars['--scorebug-team-name-font-size'],
    0.6,
    1.4,
    0.05
  );

  // Gradient controls defaults
  initializeDefaultGradientControlsOnce();
}

// Helper functions for setting input values safely
function setValue(id, value) {
  const el = document.getElementById(id);
  if (!el) return;
  if (typeof value === 'undefined' || value === null) return;
  el.value = value;
}

function setCheckbox(id, checked) {
  const el = document.getElementById(id);
  if (!el) return;
  el.checked = !!checked;
}

function setSelect(id, value) {
  const el = document.getElementById(id);
  if (!el) return;
  if (typeof value === 'undefined' || value === null) return;
  el.value = value;
}

function setColor(id, value) {
  const el = document.getElementById(id);
  if (!el || !value) return;
  if (value.startsWith('#') && (value.length === 7 || value.length === 4)) {
    el.value = value;
  }
}

// Rem slider sync helper
function syncRemSliderFromVar(sliderId, labelId, cssValue, min, max, step) {
  const slider = document.getElementById(sliderId);
  const label = document.getElementById(labelId);
  if (!slider || !label || !cssValue) return;

  const match = String(cssValue).match(/([\d.]+)/);
  const numeric = match ? parseFloat(match[1]) : null;
  if (numeric !== null && !Number.isNaN(numeric)) {
    slider.min = String(min);
    slider.max = String(max);
    slider.step = String(step);
    slider.value = String(Math.min(max, Math.max(min, numeric)));
    label.textContent = slider.value + 'rem';
  }
}

// Gradient control defaults (run once)
let gradientDefaultsInitialized = false;
function initializeDefaultGradientControlsOnce() {
  if (gradientDefaultsInitialized) return;
  gradientDefaultsInitialized = true;

  // main
  setRangeValueAndLabel('grad-main-angle', 'grad-main-angle-value', 90);
  setColor('grad-main-color1', '#111111');
  setColor('grad-main-color2', '#222222');

  // away
  setRangeValueAndLabel('grad-away-angle', 'grad-away-angle-value', 90);
  setColor('grad-away-color1', '#007a33');
  setColor('grad-away-color2', '#00a94f');

  // home
  setRangeValueAndLabel('grad-home-angle', 'grad-home-angle-value', 90);
  setColor('grad-home-color1', '#4a148c');
  setColor('grad-home-color2', '#7b1fa2');
}

function setRangeValueAndLabel(rangeId, labelId, val) {
  const r = document.getElementById(rangeId);
  const l = document.getElementById(labelId);
  if (r) r.value = String(val);
  if (l) l.textContent = val + '°';
}

// -------------------------------------------------------------------
// EVENT BINDINGS
// -------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  bindTeamInputs();
  bindGameInputs();
  bindLayoutInputs();
  bindCssVariablesInputs();
  bindVisibilityInputs();
  bindExportImport();
});

// Team-related inputs
function bindTeamInputs() {
  // Away
  bindTextInput('away-name', (val) => sendStatePatch({ away: { name: val } }));
  bindTextInput('away-abbr', (val) => sendStatePatch({ away: { abbr: val } }));
  bindTextInput('away-logo', (val) => sendStatePatch({ away: { logoUrl: val } }));
  bindNumberInput('away-score', (val) => sendStatePatch({ away: { score: val } }));
  bindNumberInput('away-fouls', (val) => sendStatePatch({ away: { fouls: val } }));
  bindNumberInput('away-timeouts', (val) => sendStatePatch({ away: { timeouts: val } }));
  bindColorInput('away-primary-color', (val) => sendStatePatch({ away: { primaryColor: val } }));
  bindColorInput('away-secondary-color', (val) => sendStatePatch({ away: { secondaryColor: val } }));
  bindCheckboxInput('away-bonus', (val) => sendStatePatch({ away: { bonus: val } }));

  // Home
  bindTextInput('home-name', (val) => sendStatePatch({ home: { name: val } }));
  bindTextInput('home-abbr', (val) => sendStatePatch({ home: { abbr: val } }));
  bindTextInput('home-logo', (val) => sendStatePatch({ home: { logoUrl: val } }));
  bindNumberInput('home-score', (val) => sendStatePatch({ home: { score: val } }));
  bindNumberInput('home-fouls', (val) => sendStatePatch({ home: { fouls: val } }));
  bindNumberInput('home-timeouts', (val) => sendStatePatch({ home: { timeouts: val } }));
  bindColorInput('home-primary-color', (val) => sendStatePatch({ home: { primaryColor: val } }));
  bindColorInput('home-secondary-color', (val) => sendStatePatch({ home: { secondaryColor: val } }));
  bindCheckboxInput('home-bonus', (val) => sendStatePatch({ home: { bonus: val } }));

  // Score buttons
  const scoreButtons = document.querySelectorAll('[data-score-btn]');
  scoreButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state) return;
      const id = btn.getAttribute('data-score-btn');
      if (id === 'away-inc') {
        const newScore = (state.away.score || 0) + 1;
        sendStatePatch({ away: { score: newScore } });
      } else if (id === 'away-dec') {
        const newScore = Math.max(0, (state.away.score || 0) - 1);
        sendStatePatch({ away: { score: newScore } });
      } else if (id === 'home-inc') {
        const newScore = (state.home.score || 0) + 1;
        sendStatePatch({ home: { score: newScore } });
      } else if (id === 'home-dec') {
        const newScore = Math.max(0, (state.home.score || 0) - 1);
        sendStatePatch({ home: { score: newScore } });
      }
    });
  });

  // Possession radio buttons
  const awayPossRadio = document.getElementById('away-possession-radio');
  const homePossRadio = document.getElementById('home-possession-radio');

  if (awayPossRadio) {
    awayPossRadio.addEventListener('change', () => {
      if (awayPossRadio.checked) {
        sendStatePatch({
          away: { hasPossession: true },
          home: { hasPossession: false }
        });
      }
    });
  }
  if (homePossRadio) {
    homePossRadio.addEventListener('change', () => {
      if (homePossRadio.checked) {
        sendStatePatch({
          away: { hasPossession: false },
          home: { hasPossession: true }
        });
      }
    });
  }

  // Local logo file inputs -> convert to data URL and store in state
  bindLogoFileInput('away-logo-file', 'away');
  bindLogoFileInput('home-logo-file', 'home');
}

// Local logo upload helper
function bindLogoFileInput(fileInputId, teamKey) {
  const input = document.getElementById(fileInputId);
  if (!input) return;
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const patch = {};
      patch[teamKey] = { logoUrl: dataUrl };
      sendStatePatch(patch);
      const textInputId = teamKey === 'away' ? 'away-logo' : 'home-logo';
      const textInput = document.getElementById(textInputId);
      if (textInput) textInput.value = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

// Game & clocks & date
function bindGameInputs() {
  bindTextInput('period', (val) => sendStatePatch({ game: { period: val } }));
  bindTextInput('game-date-input', (val) => sendStatePatch({ game: { dateString: val } }));

  // Game clock
  const gameClockInput = document.getElementById('game-clock-input');
  const gameClockApply = document.getElementById('game-clock-apply');
  const gameClockStart = document.getElementById('game-clock-start');
  const gameClockStop = document.getElementById('game-clock-stop');
  const gameClockReset = document.getElementById('game-clock-reset');

  if (gameClockApply && gameClockInput) {
    gameClockApply.addEventListener('click', () => {
      const ms = parseClockInputToMs(gameClockInput.value);
      sendClockCommand({ type: 'game', action: 'set', valueMs: ms });
    });
  }
  if (gameClockStart) {
    gameClockStart.addEventListener('click', () => {
      sendClockCommand({ type: 'game', action: 'start' });
    });
  }
  if (gameClockStop) {
    gameClockStop.addEventListener('click', () => {
      sendClockCommand({ type: 'game', action: 'stop' });
    });
  }
  if (gameClockReset && gameClockInput) {
    gameClockReset.addEventListener('click', () => {
      const ms = parseClockInputToMs(gameClockInput.value);
      sendClockCommand({ type: 'game', action: 'reset', valueMs: ms || 12 * 60 * 1000 });
    });
  }

  // Shot clock
  const shotClockInput = document.getElementById('shot-clock-input');
  const shotClockMaxInput = document.getElementById('shot-clock-max-input');
  const shotClockApply = document.getElementById('shot-clock-apply');
  const shotClockStart = document.getElementById('shot-clock-start');
  const shotClockStop = document.getElementById('shot-clock-stop');
  const shotClockReset = document.getElementById('shot-clock-reset');

  if (shotClockApply && shotClockInput) {
    shotClockApply.addEventListener('click', () => {
      const seconds = parseInt(shotClockInput.value, 10) || 0;
      sendClockCommand({ type: 'shot', action: 'set', valueMs: seconds * 1000 });
    });
  }
  if (shotClockStart) {
    shotClockStart.addEventListener('click', () => {
      sendClockCommand({ type: 'shot', action: 'start' });
    });
  }
  if (shotClockStop) {
    shotClockStop.addEventListener('click', () => {
      sendClockCommand({ type: 'shot', action: 'stop' });
    });
  }
  if (shotClockReset) {
    shotClockReset.addEventListener('click', () => {
      sendClockCommand({ type: 'shot', action: 'reset' });
    });
  }
  if (shotClockMaxInput) {
    shotClockMaxInput.addEventListener('change', () => {
      const seconds = parseInt(shotClockMaxInput.value, 10) || 24;
      sendClockCommand({ type: 'shot', action: 'setMax', valueMs: seconds * 1000 });
    });
  }

  // Clock mode + custom text
  const clockModeSelect = document.getElementById('clock-mode');
  const clockCustomInput = document.getElementById('clock-custom-input');

  if (clockModeSelect) {
    clockModeSelect.addEventListener('change', () => {
      sendStatePatch({ game: { clockMode: clockModeSelect.value } });
    });
  }
  if (clockCustomInput) {
    clockCustomInput.addEventListener('change', () => {
      sendStatePatch({ game: { clockCustomText: clockCustomInput.value } });
    });
    clockCustomInput.addEventListener('input', () => {
      sendStatePatch({ game: { clockCustomText: clockCustomInput.value } });
    });
  }
}

// Layout & scale
function bindLayoutInputs() {
  const layoutPosition = document.getElementById('layout-position');
  const layoutAlign = document.getElementById('layout-align');
  const scaleSlider = document.getElementById('css-scale');
  const scaleValueLabel = document.getElementById('css-scale-value');

  if (layoutPosition) {
    layoutPosition.addEventListener('change', () => {
      sendStatePatch({ layout: { position: layoutPosition.value } });
    });
  }
  if (layoutAlign) {
    layoutAlign.addEventListener('change', () => {
      sendStatePatch({ layout: { align: layoutAlign.value } });
    });
  }
  if (scaleSlider) {
    scaleSlider.addEventListener('input', () => {
      const val = parseFloat(scaleSlider.value) || 1;
      if (scaleValueLabel) {
        scaleValueLabel.textContent = val.toFixed(2);
      }
      sendStatePatch({ cssVars: { '--scorebug-scale': String(val) } });
    });
  }

  // Border radius rem slider
  bindRemSlider(
    'css-border-radius-slider',
    'css-border-radius-value',
    (valRem) => {
      sendStatePatch({ cssVars: { '--scorebug-border-radius': valRem } });
      const borderText = document.getElementById('css-border-radius');
      if (borderText) borderText.value = valRem;
    }
  );
}

// CSS variables / theme inputs
function bindCssVariablesInputs() {
  // Font family & base size
  const fontFamilySelect = document.getElementById('css-font-family');
  if (fontFamilySelect) {
    fontFamilySelect.addEventListener('change', () => {
      sendStatePatch({ cssVars: { '--scorebug-font-family': fontFamilySelect.value } });
    });
  }
  bindTextInput('css-base-font-size', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-base-font-size': val } })
  );

  // Text colors
  bindColorInput('css-text-primary', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-text-color-primary': val } })
  );
  bindColorInput('css-text-secondary', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-text-color-secondary': val } })
  );

  // Accent colors
  bindColorInput('css-accent-possession', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-accent-possession': val } })
  );
  bindColorInput('css-accent-bonus', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-accent-bonus': val } })
  );
  bindColorInput('css-accent-clock', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-accent-clock': val } })
  );

  // Gradients (raw CSS strings)
  bindTextInput('css-bg-gradient', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-bg-gradient': val } })
  );
  bindTextInput('css-away-gradient', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-team-away-bg-gradient': val } })
  );
  bindTextInput('css-home-gradient', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-team-home-bg-gradient': val } })
  );
  bindTextInput('css-clock-bg', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-clock-bg': val } })
  );

  // Border/padding text
  bindTextInput('css-border-radius', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-border-radius': val } })
  );
  bindTextInput('css-padding-x', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-padding-x': val } })
  );
  bindTextInput('css-padding-y', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-padding-y': val } })
  );

  // Logos & font sizes text fields
  bindTextInput('css-logo-width', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-logo-width': val } })
  );
  bindTextInput('css-logo-height', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-logo-height': val } })
  );
  bindTextInput('css-logo-radius', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-logo-border-radius': val } })
  );
  bindTextInput('css-score-font-size', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-score-font-size': val } })
  );
  bindTextInput('css-team-name-font-size', (val) =>
    sendStatePatch({ cssVars: { '--scorebug-team-name-font-size': val } })
  );

  // rem sliders for logo size / font sizes
  bindRemSlider(
    'css-logo-size-slider',
    'css-logo-size-value',
    (valRem) => {
      sendStatePatch({
        cssVars: {
          '--scorebug-logo-width': valRem,
          '--scorebug-logo-height': valRem
        }
      });
      const w = document.getElementById('css-logo-width');
      const h = document.getElementById('css-logo-height');
      if (w) w.value = valRem;
      if (h) h.value = valRem;
    }
  );

  bindRemSlider(
    'css-score-font-size-slider',
    'css-score-font-size-value',
    (valRem) => {
      sendStatePatch({ cssVars: { '--scorebug-score-font-size': valRem } });
      const t = document.getElementById('css-score-font-size');
      if (t) t.value = valRem;
    }
  );

  bindRemSlider(
    'css-team-name-font-size-slider',
    'css-team-name-font-size-value',
    (valRem) => {
      sendStatePatch({ cssVars: { '--scorebug-team-name-font-size': valRem } });
      const t = document.getElementById('css-team-name-font-size');
      if (t) t.value = valRem;
    }
  );

  // Gradient color pickers + angle sliders -> build linear-gradient()
  setupGradientBuilder(
    'main',
    'grad-main-angle',
    'grad-main-angle-value',
    'grad-main-color1',
    'grad-main-color2',
    'css-bg-gradient',
    '--scorebug-bg-gradient'
  );
  setupGradientBuilder(
    'away',
    'grad-away-angle',
    'grad-away-angle-value',
    'grad-away-color1',
    'grad-away-color2',
    'css-away-gradient',
    '--scorebug-team-away-bg-gradient'
  );
  setupGradientBuilder(
    'home',
    'grad-home-angle',
    'grad-home-angle-value',
    'grad-home-color1',
    'grad-home-color2',
    'css-home-gradient',
    '--scorebug-team-home-bg-gradient'
  );
}

// Visibility toggles
function bindVisibilityInputs() {
  bindCheckboxInput('toggle-logos', (val) =>
    sendStatePatch({ visibility: { showLogos: val } })
  );
  bindCheckboxInput('toggle-possession', (val) =>
    sendStatePatch({ visibility: { showPossession: val } })
  );
  bindCheckboxInput('toggle-bonus', (val) =>
    sendStatePatch({ visibility: { showBonus: val } })
  );
  bindCheckboxInput('toggle-fouls-to', (val) =>
    sendStatePatch({ visibility: { showFoulsTimeouts: val } })
  );
  bindCheckboxInput('toggle-shotclock', (val) =>
    sendStatePatch({ visibility: { showShotClock: val } })
  );
  bindCheckboxInput('toggle-center', (val) =>
    sendStatePatch({ visibility: { showCenterPanel: val } })
  );
  bindCheckboxInput('toggle-date', (val) =>
    sendStatePatch({ visibility: { showDate: val } })
  );
  bindCheckboxInput('game-date-toggle', (val) =>
    sendStatePatch({ visibility: { showDate: val } })
  );
}

// Export / Import JSON
function bindExportImport() {
  const btnExport = document.getElementById('btn-export-state');
  const inputImport = document.getElementById('input-import-state');

  if (btnExport) {
    btnExport.addEventListener('click', () => {
      if (!state) return;
      const blob = new Blob([JSON.stringify(state, null, 2)], {
        type: 'application/json'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'scorebug_state.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  }

  if (inputImport) {
    inputImport.addEventListener('change', () => {
      const file = inputImport.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(reader.result);
          socket.emit('updateState', imported);
        } catch (e) {
          alert('Invalid JSON file');
        }
      };
      reader.readAsText(file);
    });
  }
}

// Generic binding helpers
function bindTextInput(id, handler) {
  const el = document.getElementById(id);
  if (!el) return;

  // Fire on blur/enter
  el.addEventListener('change', () => {
    handler(el.value);
  });

  // And as you type
  el.addEventListener('input', () => {
    handler(el.value);
  });
}

function bindNumberInput(id, handler) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('change', () => {
    const val = parseInt(el.value, 10) || 0;
    handler(val);
  });
}

function bindCheckboxInput(id, handler) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('change', () => {
    handler(el.checked);
  });
}

function bindColorInput(id, handler) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('change', () => {
    handler(el.value);
  });
}

// Rem slider binder: slider -> CSS var string like "1.5rem"
function bindRemSlider(sliderId, labelId, handler) {
  const slider = document.getElementById(sliderId);
  const label = document.getElementById(labelId);
  if (!slider || !label) return;

  slider.addEventListener('input', () => {
    const val = parseFloat(slider.value) || 0;
    const remStr = val.toFixed(2).replace(/0+$/, '').replace(/\.$/, '') + 'rem';
    label.textContent = remStr;
    handler(remStr);
  });
}

// Gradient builder helper
function setupGradientBuilder(
  key,
  angleId,
  angleLabelId,
  color1Id,
  color2Id,
  textId,
  cssVarName
) {
  const angleEl = document.getElementById(angleId);
  const angleLabel = document.getElementById(angleLabelId);
  const c1 = document.getElementById(color1Id);
  const c2 = document.getElementById(color2Id);
  const text = document.getElementById(textId);

  if (!angleEl || !angleLabel || !c1 || !c2 || !text) return;

  const update = () => {
    const angle = parseInt(angleEl.value, 10) || 0;
    const color1 = c1.value || '#000000';
    const color2 = c2.value || '#000000';
    const gradient = `linear-gradient(${angle}deg, ${color1}, ${color2})`;
    text.value = gradient;
    angleLabel.textContent = angle + '°';
    const patch = { cssVars: {} };
    patch.cssVars[cssVarName] = gradient;
    sendStatePatch(patch);
  };

  angleEl.addEventListener('input', update);
  c1.addEventListener('change', update);
  c2.addEventListener('change', update);
}
