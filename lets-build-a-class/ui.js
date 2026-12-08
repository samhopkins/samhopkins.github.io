/* Let's Build a Class: screens, rendering and input.
   The rules and the game copy come from window.Model (model.js).
   Pixel-art scenes come from window.Scenes (scenes.js); the page works without it. */
(function () {
  'use strict';

  const M = window.Model;
  if (!M) return;

  const $ = id => document.getElementById(id);
  const STEPS = M.STEPS, N = STEPS.length, fmt = M.fmt;
  const SCREENS = ['start', 'play', 'over', 'end'];
  const narrow = window.matchMedia('(max-width: 979.98px)');
  const hasScenes = !!(window.Scenes && typeof window.Scenes.play === 'function');

  const SWATCHES = [['oral', 'Oral'], ['quiz', 'Written'], ['grade', 'Grading']];
  const SCENE_ALT = {
    start: 'Pixel art: a full lecture hall. A student raises a hand and the head TA waves from the front.',
    nopsets: 'Pixel art: students asleep at their desks. A cobweb hangs on the pset drop box and a tumbleweed rolls past.',
    claude: 'Pixel art: every student sits behind a laptop. Writeups marked 100 overflow the pset drop box while two TAs stare.',
    taquit: 'Pixel art: the TAs march out of the lecture hall in a line while puzzled students watch.'
  };
  function endAlt(data) {
    const room = data.engage <= 1 ? 'nearly empty' : data.engage <= 3 ? 'partly full' : 'full';
    return 'Pixel art: the lecture hall in week 14, ' + room + '.' +
      (data.riot ? ' Students hold protest signs.' : '') +
      (data.oh === 0 ? ' The TAs are buried in paper.' : '');
  }

  /* All state, as plain JSON. answers always holds exactly the steps before `step`
     (plus the fatal one on the game-over screen). */
  let state = fresh();
  function fresh() { return { screen: 'start', step: 0, answers: {}, loss: null }; }

  let question = null;      // the Model.question on screen
  let previewIndex = null;  // option being pointed at or focused
  let sceneHandle = null;
  let shownAt = 0;          // when the current screen or question was drawn
  const pointer = { x: -1, y: -1 };   // where the pointer was last seen
  const still = { x: -1, y: -1 };     // where it was when the options were drawn

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* Hyphenated words stay on one line, in headlines and in running text. */
  const HYPHENATED = /(\S*-\S*)/;
  function setHead(node, text) {
    node.textContent = '';
    for (const part of String(text == null ? '' : text).split(HYPHENATED)) {
      if (part) node.append(part.includes('-') ? el('span', 'nb', part) : part);
    }
    return node;
  }
  const head = (tag, cls, text) => setHead(el(tag, cls), text);

  /* Text in the body face, with its numerals set in the display face (they read much more clearly). */
  const NUMERAL = /\d+(?:\.\d+)?%?/g;
  function numerals(node, text) {
    let last = 0, m;
    NUMERAL.lastIndex = 0;
    while ((m = NUMERAL.exec(text))) {
      if (m.index > last) node.append(text.slice(last, m.index));
      node.append(el('span', 'num', m[0]));
      last = m.index + m[0].length;
    }
    if (last < text.length) node.append(text.slice(last));
  }
  function setText(node, text) {
    node.textContent = '';
    for (const part of String(text == null ? '' : text).split(HYPHENATED)) {
      if (part) numerals(part.includes('-') ? node.appendChild(el('span', 'nb')) : node, part);
    }
    return node;
  }
  const rich = (tag, cls, text) => setText(el(tag, cls), text);

  /* ---------- scenes ---------- */
  function stopScene() {
    try { if (sceneHandle && sceneHandle.stop) sceneHandle.stop(); } catch (e) { /* scene already gone */ }
    sceneHandle = null;
  }
  function playScene(canvasId, name, data) {
    stopScene();
    const canvas = $(canvasId);
    canvas.setAttribute('aria-label', name === 'end' ? endAlt(data) : SCENE_ALT[name]);
    if (!hasScenes) return;
    try { sceneHandle = window.Scenes.play(canvas, name, data) || null; } catch (e) { sceneHandle = null; }
  }
  function drawFace() {
    const canvas = $('face');
    try {
      if (window.Scenes?.face) { window.Scenes.face(canvas); return; }
    } catch (e) { /* fall through to the stand-in */ }
    const c = canvas.getContext('2d');
    if (!c) return;
    const css = getComputedStyle(document.documentElement);
    const col = name => css.getPropertyValue(name).trim();
    const r = (color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
    r(col('--ink'), 4, 2, 8, 3); r(col('--ink'), 3, 3, 1, 5); r(col('--ink'), 12, 3, 1, 5);
    r(col('--chalk'), 4, 5, 8, 6);
    r(col('--ink'), 5, 7, 2, 2); r(col('--ink'), 9, 7, 2, 2); r(col('--ink'), 7, 8, 2, 1);
    r(col('--pink'), 7, 10, 2, 1);
    r(col('--mint'), 3, 12, 10, 4); r(col('--chalk'), 7, 11, 2, 2);
  }

  /* Pixel art is even only when each art pixel covers a whole number of screen pixels.
     Each scene gets the widest such width that fits the slot the layout gives it (--scene-w);
     the stylesheet hugs the frame around the canvas and centres it. If that would leave
     more than 40% of the slot empty, the scene fills the slot instead. */
  const SLOTS = [$('scene-start').parentElement, $('scene-over').closest('.tv'), $('scene-end').parentElement];
  function snapScenes() {
    const unit = 256 / (window.devicePixelRatio || 1);
    for (const slot of SLOTS) {
      const room = slot.getBoundingClientRect().width - 8;      // less the 4px frame on each side
      const snapped = Math.floor((room + 0.01) / unit) * unit;
      if (room > 0) slot.style.setProperty('--scene-w', (snapped >= room * 0.6 ? snapped : room) + 'px');
      else slot.style.removeProperty('--scene-w');
    }
  }
  if (window.ResizeObserver) {
    const watcher = new window.ResizeObserver(snapScenes);
    SLOTS.forEach(slot => watcher.observe(slot));
  }
  window.addEventListener('resize', snapScenes);

  /* ---------- TA time-o-meter ---------- */
  function buildGauge(root) {
    const g = { seg: {}, num: {} };
    g.img = el('div', 'gauge');
    g.img.id = 'meter-gauge';
    g.img.setAttribute('role', 'img');
    g.img.style.setProperty('--budget', M.BUDGET);

    const bar = el('div', 'gauge__bar');
    for (const key of ['oral', 'quiz', 'grade', 'ghost', 'oh']) {
      const seg = el('span', 'seg seg--' + key + ' is-zero');
      seg.style.setProperty('--v', 0);
      g.num[key] = el('span', 'seg__n');
      seg.append(g.num[key]);
      if (key === 'oh') seg.append(el('span', 'seg__label', 'office hours'));
      g.seg[key] = seg;
      bar.append(seg);
    }

    const scale = el('div', 'gauge__scale');
    for (let i = 0; i <= M.BUDGET; i++) {
      const major = i % 5 === 0;
      const tick = el('span', major ? 'tick tick--major' : 'tick');
      tick.style.setProperty('--i', i);
      if (major) tick.append(el('b', '', String(i)));
      scale.append(tick);
    }
    g.img.append(bar, scale);

    const legend = el('ul', 'legend');
    legend.id = 'meter-legend';
    for (const [key, name] of SWATCHES) {
      const li = el('li', 'legend__item');
      li.append(el('span', 'sw sw--' + key), name);
      legend.append(li);
    }
    root.append(g.img, legend);
    return g;
  }

  function setMeter() {
    const d = M.derive(state.answers);
    const hovered = question && question.meter && previewIndex != null ? question.options[previewIndex] : null;
    const opt = hovered && hovered.cost > 0 ? hovered : null;    // a free option has nothing to preview
    const would = d.used + (opt ? opt.cost : 0);
    const danger = !!opt && would > M.BUDGET;
    const ghost = opt ? Math.min(opt.cost, d.oh) : 0;            // the striped preview never runs off the gauge
    const g = gauge;

    const shown = { oral: d.oral, quiz: d.quiz, grade: d.grade, ghost, oh: d.oh - ghost };
    for (const key in shown) {
      g.seg[key].style.setProperty('--v', shown[key]);
      g.seg[key].classList.toggle('is-zero', shown[key] === 0);
      g.seg[key].classList.toggle('is-thin', shown[key] > 0 && shown[key] < 2);   // too thin to hold its number
      g.num[key].textContent = key === 'ghost' ? (opt ? '+' + fmt(opt.cost) : '') : fmt(shown[key]);
    }
    g.img.setAttribute('aria-label',
      'TA time: ' + fmt(d.used) + ' of ' + M.BUDGET + ' minutes per student per week. ' +
      'Oral check-ins ' + fmt(d.oral) + ', written check-ins ' + fmt(d.quiz) + ', grading ' + fmt(d.grade) +
      '. Office hours left: ' + fmt(d.oh) + ' minutes.');

    /* The readout always holds what is committed; while previewing, the would-be total stands in for it. */
    $('meter-used').textContent = fmt(d.used);
    $('meter-used').hidden = !!opt;
    $('meter-would').textContent = opt ? fmt(would) : '';
    $('meter-would').hidden = !opt;
    $('meter').classList.toggle('is-danger', danger);
  }

  function setPreview(index) {
    if (index === previewIndex) return;
    previewIndex = index;
    if (state.screen === 'play') setMeter();
  }

  /* ---------- legal pad ---------- */
  function buildPad(root, prefix) {
    const p = { prev: {} };
    const bind = el('div', 'pad__bind');
    bind.setAttribute('aria-hidden', 'true');
    const body = el('div', 'pad__body');
    p.rows = el('dl', 'pad__rows');
    p.rows.id = prefix + '-rows';
    body.append(el('h2', 'pad__title', 'SYLLABUS'), p.rows);
    root.append(bind, body);
    return p;
  }

  function setPad(p, answers, currentId, animate) {
    p.rows.textContent = '';
    for (const line of M.padLines(answers)) {
      const row = el('div', 'pad__row');
      row.dataset.row = line.id;
      const dd = el('dd', '');
      const current = (line.ids || [line.id]).includes(currentId);
      if (line.value == null) {
        const blank = el('span', 'pad__blank');
        blank.setAttribute('aria-hidden', 'true');
        dd.append(blank, el('span', 'sr-only', current ? 'deciding now' : 'not decided yet'));
      } else {
        setText(dd, line.value);
      }
      if (current) row.classList.add('is-current');
      const before = p.prev[line.id];
      if (animate && line.value != null && before !== undefined && before !== line.value) row.classList.add('is-stamped');
      p.prev[line.id] = line.value;
      row.append(el('dt', '', line.label), dd);
      p.rows.append(row);
    }
  }

  /* ---------- build the static parts once ---------- */
  const gauge = buildGauge($('meter'));
  const playPad = buildPad($('pad'), 'pad');
  $('meter-of').textContent = '/ ' + M.BUDGET + ' min';
  for (let i = 0; i < N; i++) $('pips').append(el('span', 'pip'));
  if (!hasScenes) document.documentElement.classList.add('no-scenes');
  drawFace();

  /* ---------- screens ---------- */
  function announce(text) {
    const live = $('live');
    live.textContent = '';
    window.requestAnimationFrame(() => { live.textContent = text; });
  }

  function renderOptions() {
    const box = $('opts');
    const tiles = question.options.every(o => !o.name);
    box.textContent = '';
    /* drawn under a resting pointer, an option must not look chosen: no hover colour until the pointer moves */
    box.className = (tiles ? 'opts opts--tiles' : 'opts') + ' is-still';
    still.x = pointer.x;
    still.y = pointer.y;
    question.options.forEach((o, i) => {
      const b = el('button', o.name ? 'opt opt--row' : 'opt opt--tile');
      b.type = 'button';
      b.id = 'opt-' + i;
      b.dataset.index = i;
      if (i < 9) b.setAttribute('aria-keyshortcuts', String(i + 1));
      b.append(o.name ? head('span', 'opt__name', o.name) : el('span', 'opt__big', o.big));
      if (o.chip != null) {
        const chip = el('span', o.cost > 0 ? 'opt__chip' : 'opt__chip is-free');
        chip.append(el('span', 'sr-only', 'TA time: '), o.chip);
        b.append(chip);
      }
      if (o.desc) b.append(rich('span', 'opt__desc', o.desc));
      box.append(b);
    });
  }

  function renderPlay(opts) {
    const a = state.answers, id = STEPS[state.step];
    question = M.question(id, a);
    previewIndex = null;

    setHead($('q-prompt'), question.prompt);
    setText($('q-hint'), question.hint || '');
    $('q-hint').hidden = !question.hint;

    const label = 'Decision ' + (state.step + 1) + ' of ' + N;
    $('pips').setAttribute('aria-label', label);
    Array.prototype.forEach.call($('pips').children, (pip, i) => {
      pip.className = 'pip' + (i < state.step ? ' is-done' : i === state.step ? ' is-now' : '');
    });
    $('btn-back').disabled = state.step === 0;

    renderOptions();
    const card = $('q-card');
    card.classList.remove('is-new');
    if (opts.animate) { void card.offsetWidth; card.classList.add('is-new'); }

    setPad(playPad, a, id, opts.animate && opts.stamp !== false);
    setMeter();
    announce(label + '. ' + question.prompt + (question.hint ? ' ' + question.hint : '') +
      ' TA time ' + fmt(M.derive(a).used) + ' of ' + M.BUDGET + '.');
  }

  function renderOver() {
    const title = M.lossTitle(state.loss);
    setHead($('over-title'), title);
    playScene('scene-over', state.loss);
    announce('Game over. ' + title);
  }

  function renderEnd() {
    const r = M.report(state.answers);
    for (const [listId, items, mark] of [['end-good', r.good, 'plus'], ['end-bad', r.bad, 'minus']]) {
      const ul = $(listId);
      ul.textContent = '';
      for (const item of items) {
        const li = el('li', 'list__item');
        const block = el('span', 'mark mark--' + mark);
        block.setAttribute('aria-hidden', 'true');
        li.append(block, head('strong', '', item));
        ul.append(li);
      }
    }
    playScene('scene-end', 'end', { engage: r.engage, morale: r.morale, riot: r.riot, oh: r.d.oh, used: r.d.used });
    announce('Semester report.');
  }

  /* A cost that shows itself the moment it is chosen. */
  function showAlert(lines) {
    const box = $('alert'), list = $('alert-list');
    list.textContent = '';
    for (const line of lines) {
      const li = el('li', 'alert__item');
      const bang = el('span', 'mark mark--bang');
      bang.setAttribute('aria-hidden', 'true');
      li.append(bang, head('span', '', line));
      list.append(li);
    }
    if (box.open) return;
    if (typeof box.showModal === 'function') box.showModal(); else box.setAttribute('open', '');
    shownAt = window.performance.now();     // the tap that chose the option cannot also dismiss this
  }
  function hideAlert() {
    const box = $('alert');
    if (!box.open) return;
    if (typeof box.close === 'function') box.close(); else box.removeAttribute('open');
  }

  /* opts: { animate, focus, scroll } describe how we got here. */
  function render(opts) {
    opts = opts || {};
    const active = document.activeElement;
    const lostFocus = !!active && active !== document.body &&
      ($('opts').contains(active) || active.id === 'btn-back' || opts.focus);

    hideAlert();
    for (const s of SCREENS) $('screen-' + s).hidden = s !== state.screen;
    stopScene();
    snapScenes();

    if (state.screen === 'start') playScene('scene-start', 'start');
    else if (state.screen === 'play') renderPlay(opts);
    else if (state.screen === 'over') renderOver();
    else renderEnd();

    /* Keep keyboard focus on the new content when the control that had it went away. */
    if (opts.focus || lostFocus) {
      const target = { start: 'start-title', play: 'q-card', over: 'over-stamp', end: 'end-title' }[state.screen];
      const keep = state.screen === 'play' && active && active.id === 'btn-back' && !active.disabled && !opts.focus;
      if (!keep) $(target).focus({ preventScroll: true });
    }

    /* One column: every question sits at the same place, at the top. Three columns: only move
       if the new question starts above the window. */
    if (opts.scroll === 'top' || (opts.scroll === 'question' && narrow.matches)) window.scrollTo(0, 0);
    else if (opts.scroll === 'question') {
      const top = $('q').getBoundingClientRect().top;
      if (top < 0) window.scrollTo(0, Math.max(0, top + window.scrollY - 20));
    }
    shownAt = window.performance.now();
  }

  /* ---------- moves ---------- */
  function begin() {
    state = { screen: 'play', step: 0, answers: {}, loss: null };
    playPad.prev = {};
    render({ focus: true, scroll: 'top' });
  }

  function choose(index) {
    if (state.screen !== 'play' || !question) return;
    const opt = question.options[index];
    if (!opt) return;
    let step = state.step;
    state.answers[STEPS[step]] = opt.v;
    let loss = M.checkLoss(state.answers, STEPS[step]);
    const alerts = loss ? [] : M.alerts(state.answers, STEPS[step]);
    /* A question with only one possible answer answers itself. */
    while (!loss && step + 1 < N && forced(step + 1)) {
      step += 1;
      state.answers[STEPS[step]] = M.question(STEPS[step], state.answers).options[0].v;
      loss = M.checkLoss(state.answers, STEPS[step]);
      if (!loss) alerts.push(...M.alerts(state.answers, STEPS[step]));
    }
    if (loss) {
      state.step = step;        // the fatal step
      state.loss = loss;
      state.screen = 'over';
      render({ focus: true, scroll: 'top' });
    } else if (step === N - 1) {
      state.step = N;
      state.screen = 'end';
      render({ focus: true, scroll: 'top' });
    } else {
      state.step = step + 1;
      render({ animate: true, scroll: 'question' });
      if (alerts.length) showAlert(alerts);
    }
  }

  const forced = step => M.question(STEPS[step], state.answers).options.length < 2;
  /* Drop the answer before `state.step`, and any self-answered ones before that. */
  function unanswer() {
    do {
      state.step -= 1;
      delete state.answers[STEPS[state.step]];
    } while (state.step > 0 && forced(state.step));
  }

  function back() {
    if (state.screen !== 'play' || state.step === 0) return;
    unanswer();
    render({ animate: true, stamp: false, scroll: 'question' });
  }

  /* ---------- input ---------- */
  $('btn-start').addEventListener('click', begin);
  $('btn-back').addEventListener('click', back);
  $('btn-restart').addEventListener('click', begin);
  $('btn-again').addEventListener('click', begin);
  $('btn-alert-ok').addEventListener('click', hideAlert);

  const optIndex = e => {
    const b = e.target instanceof Element ? e.target.closest('.opt') : null;
    return b ? Number(b.dataset.index) : null;
  };
  const optsBox = $('opts');
  optsBox.addEventListener('click', e => { const i = optIndex(e); if (i != null) choose(i); });
  /* Hover colour and preview on real pointer movement only, so a pointer left resting where the
     last choice was made does not light up or preview whatever the next question puts under it. */
  document.addEventListener('pointerdown', e => { pointer.x = e.clientX; pointer.y = e.clientY; }, true);
  document.addEventListener('pointermove', e => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (e.pointerType !== 'touch' && (pointer.x !== still.x || pointer.y !== still.y)) optsBox.classList.remove('is-still');
  }, true);
  optsBox.addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch' && !optsBox.classList.contains('is-still')) setPreview(optIndex(e));
  });
  /* scrolling can slide a different option under a still pointer */
  optsBox.addEventListener('pointerover', e => { if (previewIndex != null && e.pointerType !== 'touch') setPreview(optIndex(e)); });
  optsBox.addEventListener('pointerleave', () => setPreview(null));
  optsBox.addEventListener('focusin', e => {
    const b = e.target instanceof Element ? e.target.closest('.opt') : null;
    let keyboard = false;
    try { keyboard = !!b && b.matches(':focus-visible'); } catch (err) { /* older browser */ }
    if (keyboard) setPreview(Number(b.dataset.index));
  });
  optsBox.addEventListener('focusout', () => setPreview(null));

  /* The next screen is drawn under the pointer at once, so the second click of a
     double-click or double-tap would answer it too. Clicks from the keyboard have detail 0. */
  document.addEventListener('click', e => {
    if (e.detail && e.timeStamp - shownAt < 300) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  /* Number keys 1-9 pick an option. */
  document.addEventListener('keydown', e => {
    if (state.screen !== 'play' || $('alert').open || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length !== 1 || e.key < '1' || e.key > '9') return;
    const index = Number(e.key) - 1;
    if (!question || index >= question.options.length) return;
    e.preventDefault();
    choose(index);
  });

  /* ---------- boot, and state that survives a hot republish ---------- */
  function restore(saved) {
    if (!saved || typeof saved !== 'object' || SCREENS.indexOf(saved.screen) < 1) return fresh();
    const given = saved.answers && typeof saved.answers === 'object' ? saved.answers : {};
    const answers = {};
    let step = 0, loss = null;
    for (; step < N; step++) {            // replay the saved answers through the rules
      const id = STEPS[step];
      if (!Object.prototype.hasOwnProperty.call(given, id)) break;
      if (!M.question(id, answers).options.some(o => o.v === given[id])) break;
      answers[id] = given[id];
      loss = M.checkLoss(answers, id);
      if (loss) break;
    }
    if (loss) {
      if (saved.screen === 'over') return { screen: 'over', step, answers, loss };
      delete answers[STEPS[step]];
      return { screen: 'play', step, answers, loss: null };
    }
    if (step === N) return { screen: 'end', step: N, answers, loss: null };
    return { screen: 'play', step, answers, loss: null };
  }

  function start(saved) {
    state = restore(saved ?? window.claude?.hot?.data);
    render({});
  }

  window.claude?.hot?.snapshot?.(() => state);
  if (window.claude?.hot?.ready) window.claude.hot.ready(start);
  else start(window.claude?.hot?.data ?? {});
})();
