(() => {
  const byId = id => document.getElementById(id);
  const state = Game.state;
  const C = GAME_CONFIG;
  const stage = byId('stage');
  const home = document.querySelector('[data-world-home]');
  const sound = byId('sound');
  const fullscreen = byId('fullscreen');
  const towerScroll = byId('tower-scroll');
  let lastTime;
  let accumulated = 0;

  function updateControls() {
    const mode = state.mode;
    const active = ['playing', 'falling', 'settling'].includes(mode);
    stage.dataset.mode = mode;
    byId('start-screen').hidden = mode !== 'start';
    byId('gameover-screen').hidden = mode !== 'over';
    byId('pause-screen').hidden = mode !== 'paused';
    byId('hud').hidden = !active && mode !== 'collapsing' && mode !== 'tower';
    byId('pause').hidden = !active;
    byId('aim-tip').hidden = mode !== 'playing' || state.layers > 0;
    byId('view-tower').hidden = !state.layers;
    byId('back-results').hidden = mode !== 'tower';
    byId('tower-browser').hidden = mode !== 'tower' || state.layers <= C.OVERVIEW_LAYERS;
    if (mode === 'tower' && state.layers > C.OVERVIEW_LAYERS) {
      towerScroll.max = state.layers - C.OVERVIEW_LAYERS;
      towerScroll.value = state.viewStart;
      scrollTower();
    }
    const balance = Physics.balance;
    const tip = byId('balance-tip');
    tip.hidden = mode !== 'playing' || balance.margin > 6;
    tip.textContent = balance.offset > 0 ? '重心偏右，往左疊' : '重心偏左，往右疊';
    byId('layers').textContent = state.layers;
    byId('score').textContent = state.score;
    const best = '最高 ' + state.bestLayers + ' 層　最佳 ' + state.high + ' 分';
    const record = byId('personal-best');
    record.hidden = !state.high;
    record.textContent = state.bestLayers ? best : '最佳 ' + state.high + ' 分';
    if (mode === 'over') {
      byId('result-title').textContent = state.reason === 'collapse' ? '冰塔失去平衡了！' : '冰球滑落了！';
      byId('final-layers').textContent = state.layers;
      byId('summary').textContent = '本局 ' + state.score + ' 分　完美對齊 ' + state.perfects + ' 次';
      byId('result-high').textContent = (state.record ? '新紀錄！ ' : '') + best;
    }
    sound.setAttribute('aria-pressed', String(!ScoopAudio.muted));
    fullscreen.hidden = !document.fullscreenEnabled;
    if (document.activeElement?.closest('[hidden]')) document.activeElement.blur();
  }

  function scrollTower() {
    state.viewStart = towerScroll.valueAsNumber;
    byId('tower-range').textContent = (state.viewStart + 1) + '–' + (state.viewStart + C.OVERVIEW_LAYERS) + ' 層';
  }

  function advance(ms) {
    accumulated += ms / 1000;
    while (accumulated + 1e-10 >= C.STEP) {
      Game.update();
      accumulated -= C.STEP;
    }
    Renderer.draw();
  }

  function loop(now) {
    const delta = lastTime === undefined ? 0 : Math.min(100, Math.max(0, now - lastTime));
    lastTime = now;
    advance(delta);
    requestAnimationFrame(loop);
  }

  function action() {
    ScoopAudio.unlock();
    Game.action();
  }

  async function toggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // 部分內嵌瀏覽器拒絕全螢幕，遊戲仍可在原視窗操作。
    }
  }

  window.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyF') toggleFullscreen();
    if (e.code === 'Escape' && state.mode === 'tower') {
      Game.toggleTower();
      return;
    }
    if (e.code === 'KeyP' || (e.code === 'Escape' && !document.fullscreenElement)) {
      Game.pause();
      return;
    }
    if (e.code !== 'Enter' && e.code !== 'Space') return;
    if (e.target.closest('a,button')) return;
    e.preventDefault();
    if (state.mode === 'paused') Game.pause();
    else action();
  });
  byId('game').addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || state.mode !== 'playing') return;
    e.preventDefault();
    action();
  });
  for (const id of ['btn-start', 'btn-restart']) byId(id).addEventListener('click', action);
  for (const id of ['pause-home', 'results-home']) byId(id).addEventListener('click', Game.menu);
  for (const id of ['view-tower', 'back-results']) byId(id).addEventListener('click', Game.toggleTower);
  towerScroll.addEventListener('input', scrollTower);
  stage.addEventListener('wheel', e => {
    if (state.mode !== 'tower' || state.layers <= C.OVERVIEW_LAYERS) return;
    e.preventDefault();
    towerScroll.valueAsNumber -= Math.sign(e.deltaY) * 3;
    scrollTower();
  }, { passive: false });
  for (const id of ['pause', 'resume']) byId(id).addEventListener('click', Game.pause);
  sound.addEventListener('click', () => {
    ScoopAudio.toggle();
    updateControls();
    sound.blur();
  });
  fullscreen.addEventListener('click', () => {
    fullscreen.blur();
    toggleFullscreen();
  });
  document.addEventListener('visibilitychange', () => {
    lastTime = undefined;
    if (document.hidden && ['playing', 'falling', 'settling'].includes(state.mode)) Game.pause();
  });
  home.hidden = !/\/games\/magic-scoop-stack\/(?:index\.html)?$/.test(location.pathname);
  Game.events.addEventListener('change', updateControls);
  Game.events.addEventListener('sound', e => ScoopAudio.play(e.detail, state.layers));

  // 使用和畫面同一套物理步進，測試只能經由正常操作得分。
  window.advanceTime = ms => {
    if (!Number.isFinite(ms) || ms < 0) return;
    advance(ms);
    lastTime = performance.now();
  };
  window.render_game_to_text = () => {
    const armed = state.mode === 'playing';
    const aim = armed ? Dropper.aim(state.camera) : null;
    const round = n => Math.round(n * 100) / 100;
    const describe = body => ({
      x: round(body.position.x), y: round(body.position.y - state.camera),
      angle: round(body.angle), flavor: body.flavor.name,
    });
    return JSON.stringify({
      mode: state.mode, armed, layers: state.layers, score: state.score,
      high: state.high, bestLayers: state.bestLayers, perfects: state.perfects,
      reason: state.reason, muted: ScoopAudio.muted,
      coordinates: '420×720, upper left origin, x right, y down, camera relative',
      cameraY: round(state.camera), targetX: round(Physics.top().position.x),
      landingX: aim ? round(aim.path.at(-1).x) : null,
      dropper: aim && { x: round(aim.x), y: C.DROPPER_Y, vx: round(aim.vx), flavor: aim.flavor.name },
      current: Physics.current && describe(Physics.current),
      visible: state.mode === 'tower'
        ? Physics.tower.slice(state.viewStart, state.viewStart + C.OVERVIEW_LAYERS).map((body, i) => ({
          layer: state.viewStart + i + 1, flavor: body.flavor.name, x: round(body.restX),
        }))
        : Physics.tower.slice(-18).map(describe).filter(body => body.y < C.HEIGHT + 36),
      supportMargin: round(Physics.balance.margin),
    });
  };

  Game.init();
  Renderer.load();
  Renderer.resize();
  updateControls();
  window.addEventListener('resize', Renderer.resize);
  document.addEventListener('fullscreenchange', Renderer.resize);
  requestAnimationFrame(loop);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(error => console.warn('無法啟用離線模式', error));
  }
})();
