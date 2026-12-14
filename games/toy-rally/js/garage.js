import { colors, styles } from './race.js';
import { enableSound, cue } from './sound.js';

const key = 'toyRally.garage.v1';
export const modelNames = {sport:'疾風跑車', retro:'復古敞篷', rally:'越野拉力'};
const paintNames = ['櫻桃紅','海洋藍','芒果黃','葡萄紫','青蘋綠','草莓粉','寶石藍','雪花白'];
const byId = id => document.getElementById(id);
const hex = color => '#' + colors[color].toString(16).padStart(6,'0');

function readSelection() {
  const defaults = { style:'sport', color:0, opponents:5 };
  try {
    const {style,color,opponents} = JSON.parse(localStorage.getItem(key) || '{}');
    if (styles.includes(style)) defaults.style = style;
    if (Number.isInteger(color) && color >= 0 && color < colors.length) defaults.color = color;
    if (Number.isInteger(opponents) && opponents >= 0 && opponents <= 5) defaults.opponents = opponents;
  } catch { /* Storage may be disabled. Keep the selection in memory. */ }
  return defaults;
}

export function createGarage(getView, onSave) {
  const panel = byId('garage');
  const open = byId('customize');
  const stage = byId('turntable');
  const showcase = byId('showcase');
  const selection = readSelection();
  const preview = {...selection};
  const buttons = [];
  let view, rotation, drag;

  function summary() {
    open.style.setProperty('--paint',hex(selection.color));
    const field = selection.opponents ? selection.opponents + ' 台對手' : '自己練習';
    byId('spec').textContent = modelNames[selection.style] + ' · ' + field;
  }

  function draw() {
    if (panel.open && view) view.showKart(showcase,colors[preview.color],preview.style,rotation);
  }

  function refresh() {
    for (const {button,name,value} of buttons) {
      button.setAttribute('aria-pressed',String(preview[name] === value));
    }
    byId('paint-name').textContent = paintNames[preview.color];
    byId('rivals-label').textContent = preview.opponents ? preview.opponents + ' 台' : '自己練習';
    draw();
  }

  function option(group,name,value,label) {
    const button = document.createElement('button');
    if (name === 'color') {
      button.style.setProperty('--paint',hex(value));
      button.setAttribute('aria-label',label);
      button.innerHTML = '<svg aria-hidden="true"><use href="#check"/></svg>';
    } else {
      button.textContent = label;
      if (name === 'opponents') button.setAttribute('aria-label',value ? value + ' 台對手' : '自己練習');
    }
    button.onclick = () => {
      preview[name] = value;
      refresh();
      enableSound();
      cue('select');
    };
    byId(group).append(button);
    buttons.push({button,name,value});
  }

  for (const id of styles) option('models','style',id,modelNames[id]);
  paintNames.forEach((name,i) => option('paints','color',i,name));
  for (let i=0; i<=5; i++) option('opponents','opponents',i,i || '單人');
  summary();

  // Reuse the race WebGL context. The preview only renders when something changes.
  open.onclick = () => {
    Object.assign(preview,selection);
    rotation = -0.75;
    try {
      view = getView();
      panel.showModal();
      refresh();
    } catch (error) {
      console.error(error);
      if (panel.open) panel.close();
      byId('error').showModal();
    }
  };
  byId('cancel-car').onclick = () => panel.close();
  byId('save-car').onclick = () => {
    Object.assign(selection,preview);
    try { localStorage.setItem(key,JSON.stringify(selection)); } catch { /* Session only. */ }
    summary();
    onSave();
    panel.close();
  };
  panel.onclose = () => {
    drag = null;
    view.closeShowroom();
  };
  stage.onpointerdown = event => {
    if (drag || event.button !== 0) return;
    event.preventDefault();
    stage.setPointerCapture(event.pointerId);
    drag = { id:event.pointerId, x:event.clientX, angle:rotation };
  };
  stage.onpointermove = event => {
    if (event.pointerId !== drag?.id) return;
    rotation = drag.angle - (event.clientX - drag.x) * 2 * Math.PI / stage.clientWidth;
    draw();
  };
  stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = event => {
    if (event.pointerId === drag?.id) drag = null;
  };
  return {selection,preview,draw,summary};
}
