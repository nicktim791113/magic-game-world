const Game = (() => {
  const C = GAME_CONFIG;
  const state = {
    mode: 'start', score: 0, layers: 0, perfects: 0, high: 0, bestLayers: 0,
    camera: 0, time: 0, reason: '', record: false, modeTime: 0, viewStart: 0,
  };
  let resumeMode;
  const events = new EventTarget();

  function readBest(key) {
    try {
      const value = Number(localStorage.getItem(key));
      return Number.isSafeInteger(value) && value >= 0 ? value : 0;
    } catch {
      return 0;
    }
  }

  function init() {
    state.high = readBest('mss_highscore');
    state.bestLayers = readBest('mss_best_layers');
    Physics.reset();
  }

  function emit(type, detail) {
    events.dispatchEvent(new CustomEvent(type, { detail }));
  }

  function setMode(mode) {
    state.mode = mode;
    state.modeTime = 0;
    emit('change');
  }

  function start() {
    Object.assign(state, {
      score: 0, layers: 0, perfects: 0, camera: 0, reason: '', record: false,
    });
    Physics.reset();
    Dropper.reload(0);
    setMode('playing');
    emit('sound', 'start');
  }

  function action() {
    if (state.mode === 'start' || state.mode === 'over') {
      start();
    } else if (state.mode === 'playing') {
      Dropper.release(state.camera);
      setMode('falling');
      emit('sound', 'drop');
    }
  }

  function pause() {
    if (state.mode === 'paused') {
      state.mode = resumeMode;
    } else if (['playing', 'falling', 'settling'].includes(state.mode)) {
      resumeMode = state.mode;
      state.mode = 'paused';
    }
    emit('change');
  }

  function stack(offset) {
    const perfect = state.layers > 0 && Math.abs(offset) <= C.PERFECT_THRESHOLD;
    state.layers++;
    state.score += 1 + (perfect ? C.PERFECT_BONUS : 0);
    if (perfect) state.perfects++;
    state.record ||= state.score > state.high;
    if (state.record || state.layers > state.bestLayers) {
      state.high = Math.max(state.high, state.score);
      state.bestLayers = Math.max(state.bestLayers, state.layers);
      try {
        localStorage.setItem('mss_highscore', String(state.high));
        localStorage.setItem('mss_best_layers', String(state.bestLayers));
      } catch {
        // 私密瀏覽或空間已滿時，本次遊戲仍可繼續。
      }
    }
    emit('stack', { perfect, x: Physics.top().position.x, y: Physics.surfaceY() });
    emit('sound', perfect ? 'perfect' : 'stack');
    Dropper.reload(state.layers);
    setMode('playing');
  }

  function update() {
    if (state.mode === 'paused') return;
    state.time += C.STEP;
    state.modeTime += C.STEP;
    if (['start', 'over', 'tower'].includes(state.mode)) return;
    if (state.mode === 'collapsing') {
      Physics.step(state.camera, true);
      if (state.modeTime >= (state.reason === 'collapse' ? 1.14 : 0.46)) setMode('over');
      return;
    }
    const target = Math.min(0, Physics.surfaceY() - C.CAMERA_TOP);
    state.camera += (target - state.camera) * (1 - Math.exp(-9 * C.STEP));
    if (state.mode === 'playing') Dropper.update(C.STEP);

    const result = Physics.step(state.camera, false);
    if (!result) return;
    if (result.type === 'impact') {
      setMode('settling');
      emit('impact', result);
      emit('sound', 'impact');
    } else if (result.type === 'stack') {
      stack(result.offset);
    } else {
      state.reason = result.type;
      setMode('collapsing');
      emit('sound', 'over');
    }
  }

  function menu() {
    Object.assign(state, { camera: 0, score: 0, layers: 0, perfects: 0, reason: '', record: false });
    Physics.reset();
    setMode('start');
  }

  function toggleTower() {
    if (state.mode === 'tower') setMode('over');
    else if (state.mode === 'over' && state.layers > 0) {
      state.viewStart = Math.max(0, state.layers - C.OVERVIEW_LAYERS);
      setMode('tower');
    }
  }

  return { init, state, events, action, pause, menu, toggleTower, update };
})();
