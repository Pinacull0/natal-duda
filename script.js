'use strict';

const games = [
  { name: 'O Lago dos Cisnes', cover: 'assets/el-lago-de-los-cisnes-2.webp', details: '2 ingressos · Ballet de Kiev\n7 de março de 2027 · 20h\nEspaço Unimed · São Paulo' }
];
const $ = (selector) => document.querySelector(selector);
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const state = { opened: new Set(), busy: false, screen: 'intro', active: null, sound: false };
const star = '<svg aria-hidden="true"><use href="#icon-star"/></svg>';
let audioContext;
let restoreScroll = 0;

// Letter-by-letter greeting keeps its full accessible name on the heading.
function writeGreeting() {
  let index = 0;
  document.querySelectorAll('[data-write]').forEach((line) => {
    line.replaceChildren();
    for (const character of line.dataset.write) {
      const letter = document.createElement('span');
      letter.textContent = character;
      letter.style.setProperty('--delay', `${.2 + index++ * .14}s`);
      line.append(letter);
    }
  });
}

function mysteryFace(index) {
  const golden = games[index].golden;
  return `<div class="card-face mystery-side"><span class="card-label">${golden ? 'A GRANDE SURPRESA' : 'UM POUCO DE MAGIA'}</span>
    ${star.replace('<svg ', '<svg class="card-star" ')}
    <div class="card-center"><div class="card-wreath"></div><svg class="card-tree" aria-hidden="true"><use href="#icon-tree"/></svg><span class="question-mark">?</span></div>
    <span class="card-bottom"><svg aria-hidden="true"><use href="#icon-gift"/></svg><span>PRESENTE ${String(index + 1).padStart(2, '0')}</span><span class="card-instruction">${golden ? 'O MELHOR FICA PARA O FINAL' : 'TOQUE PARA DESCOBRIR'}</span></span></div>`;
}

function renderCards() {
  $('#cards-grid').innerHTML = games.map((game, i) => `<div class="card-cell" style="--delay:${i * .12}s"><button class="gift-card card-gold" type="button" data-index="${i}" aria-label="Abrir presente ${i + 1}${game.golden ? ', surpresa dourada. Abra os outros quatro primeiro.' : ''}" ${game.golden ? 'disabled' : ''}>${mysteryFace(i)}</button></div>`).join('');
  $('#progress-stars').innerHTML = games.map(() => star).join('');
  $('#gifts-pending').hidden = games.length > 0;
  $('.progress').hidden = games.length === 0;
  if (games.length === 0) $('#finish-wrap').hidden = false;
}

function bell(frequency, time, duration = .8, volume = .065) {
  if (!state.sound || !audioContext) return;
  const oscillator = audioContext.createOscillator();
  const overtone = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  overtone.frequency.value = frequency * 2.76;
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(volume, time + .012);
  gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
  oscillator.connect(gain); overtone.connect(gain); gain.connect(audioContext.destination);
  oscillator.start(time); overtone.start(time);
  oscillator.stop(time + duration); overtone.stop(time + duration);
}
function chime(golden = false) {
  if (!state.sound || !audioContext) return;
  const notes = golden ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [659.25, 783.99, 1046.5];
  notes.forEach((note, i) => bell(note, audioContext.currentTime + i * .13, 1.1));
}
$('#sound-toggle').addEventListener('click', async () => {
  try {
    audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
    await audioContext.resume();
    state.sound = !state.sound;
    $('#sound-toggle').setAttribute('aria-pressed', String(state.sound));
    $('#sound-label').textContent = state.sound ? 'Som ativado' : 'Ativar som';
    if (state.sound) chime();
  } catch { $('#sound-label').textContent = 'Som indisponível'; }
});

async function changeScreen(next) {
  if (state.busy) return;
  state.busy = true;
  const wipe = $('#screen-wipe');
  const duration = motion.matches ? 1 : 550;
  await wipe.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' }).finished;
  $(`#${state.screen}`).hidden = true;
  $(`#${next}`).hidden = false;
  state.screen = next;
  window.scrollTo({ top: 0, behavior: 'instant' });
  const heading = $(`#${next} h2`) || $(`#${next} h1`);
  heading?.focus({ preventScroll: true });
  if (next === 'intro') writeGreeting();
  await wipe.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-100%)' }], { duration, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' }).finished;
  state.busy = false;
  if (next === 'final') { chime(true); burst(window.innerWidth / 2, window.innerHeight * .28, true); }
}
$('#open-gifts').addEventListener('click', () => { chime(); changeScreen('gifts'); });
$('#finish').addEventListener('click', () => changeScreen('final'));
$('.brand').addEventListener('click', (event) => { event.preventDefault(); if (!state.busy && state.screen !== 'intro') changeScreen('intro'); });
$('#restart').addEventListener('click', async () => {
  if (state.busy) return;
  state.opened.clear();
  $('#soundtrack-player').replaceChildren();
  $('#soundtrack').hidden = true;
  renderCards();
  updateProgress();
  await changeScreen('intro');
});

function updateProgress() {
  const count = state.opened.size;
  $('.progress').hidden = games.length === 0;
  $('#gifts-pending').hidden = games.length > 0;
  $('#progress-label').textContent = `${count} de ${games.length} ${games.length === 1 ? 'presente revelado' : 'presentes revelados'}`;
  [...$('#progress-stars').children].forEach((item, index) => item.classList.toggle('active', index < count));
  $('#gold-hint').hidden = games.length > 0 && count === games.length;
  $('#finish-wrap').hidden = count !== games.length;
}

$('#cards-grid').addEventListener('click', (event) => {
  const card = event.target.closest('.gift-card');
  if (!card || state.busy || card.disabled) return;
  openCard(card, Number(card.dataset.index));
});

async function openCard(card, index) {
  if (state.opened.has(index)) return;
  state.busy = true;
  state.active = { card, index };
  const game = games[index];
  const originalRect = card.getBoundingClientRect();
  const faceBackground = getComputedStyle(card.querySelector('.card-face')).background;
  const overlay = $('#reveal-overlay');
  restoreScroll = window.scrollY;
  document.body.style.overflow = 'hidden';
  document.querySelector('main').inert = true;
  $('.site-header').inert = true;
  $('.site-footer').inert = true;
  overlay.className = `reveal-overlay${game.golden ? ' is-golden' : ''}`;
  overlay.hidden = false;
  $('#reveal-title').textContent = 'Um presente está chegando';
  $('#reveal-status').textContent = game.golden ? 'Algumas surpresas valem cada segundo…' : 'Um pouquinho de suspense…';
  $('#reveal-eyebrow').textContent = game.golden ? 'GUARDAMOS UMA ÚLTIMA MAGIA' : 'UM PRESENTE PARA VOCÊ';
  $('#redeem').disabled = true;
  overlay.tabIndex = -1;
  overlay.focus({ preventScroll: true });
  const target = $('#reveal-slot').getBoundingClientRect();
  const flying = card.cloneNode(true);
  flying.removeAttribute('data-index');
  flying.removeAttribute('aria-label');
  flying.setAttribute('aria-hidden', 'true');
  flying.tabIndex = -1;
  flying.className = 'gift-card flying-card card-gold';
  flying.style.setProperty('--face-background', faceBackground);
  flying.style.width = `${target.width}px`;
  flying.style.height = `${target.height}px`;
  flying.style.aspectRatio = 'auto';
  flying.disabled = true;
  const mysteryBack = flying.firstElementChild.cloneNode(true);
  mysteryBack.style.transform = 'rotateY(180deg)';
  flying.append(mysteryBack);
  // No cover or game name is placed in the animated card until suspense ends.
  overlay.append(flying);
  card.parentElement.classList.add('is-away');
  state.active.flying = flying;
  const sx = originalRect.width / target.width;
  const sy = originalRect.height / target.height;
  const cx = target.x, cy = target.y;
  const initial = `translate(${originalRect.x - (target.width - originalRect.width) / 2}px,${originalRect.y - (target.height - originalRect.height) / 2}px) scale(${sx},${sy})`;
  const centered = `translate(${cx}px,${cy}px)`;
  const frames = motion.matches ? [
    { transform: centered, opacity: .25 }, { transform: centered, opacity: 1 }
  ] : [
    { transform: `${initial} rotateY(0deg) rotateZ(0deg)`, offset: 0 },
    { transform: `translate(${originalRect.x + (cx - originalRect.x) * .36}px,${originalRect.y + (cy - originalRect.y) * .36 - 40}px) scale(${sx + (1 - sx) * .4}) rotateY(360deg) rotateZ(-12deg)`, offset: .34 },
    { transform: `${centered} scale(1.08) rotateY(${game.golden ? 1440 : 720}deg) rotateZ(8deg)`, offset: .78 },
    { transform: `${centered} scale(1) rotateY(${game.golden ? 1800 : 1080}deg) rotateZ(0deg)`, offset: 1 }
  ];
  chime();
  await flying.animate(frames, { duration: 3000, easing: 'cubic-bezier(.22,.65,.2,1)', fill: 'forwards' }).finished;
  // Keep the mystery face opaque on both sides throughout the 3-second spin.
  const gameSide = document.createElement('div');
  mysteryBack.remove();
  gameSide.className = 'card-face game-side';
  const fallback = document.createElement('span');
  fallback.className = 'cover-fallback'; fallback.textContent = game.name;
  const cover = document.createElement('img');
  cover.src = game.cover; cover.alt = ''; cover.draggable = false;
  cover.addEventListener('error', () => cover.hidden = true);
  gameSide.append(fallback, cover);
  flying.append(gameSide);
  $('#reveal-title').textContent = game.name;
  $('#reveal-details').textContent = game.details || '';
  $('#reveal-details').hidden = !game.details;
  $('#reveal-status').textContent = `Presente revelado: ${game.name}`;
  overlay.classList.add('is-revealed');
  if (game.soundtrack && !$('#soundtrack-player').hasChildNodes()) {
    const soundtrack = $('#soundtrack');
    const player = document.createElement('iframe');
    player.src = 'https://www.youtube.com/embed/29CmoTM5Ayg?autoplay=1&playsinline=1&rel=0';
    player.title = 'Trilha sonora do presente';
    player.allow = 'autoplay; encrypted-media; picture-in-picture';
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.allowFullscreen = true;
    $('#soundtrack-player').replaceChildren(player);
    soundtrack.hidden = false;
  }

  // Info expansion moves the slot upward; measure its final position before flipping.
  const revealedTarget = $('#reveal-slot').getBoundingClientRect();
  const revealedTransform = `translate(${revealedTarget.x}px,${revealedTarget.y}px) rotateY(180deg)`;
  if (game.golden && !motion.matches) {
    $('.reveal-flash').animate([{ opacity: 0 }, { opacity: .9, offset: .3 }, { opacity: 0 }], { duration: 1000 });
  }
  burst(window.innerWidth / 2, revealedTarget.y + revealedTarget.height / 2, game.golden);
  chime(game.golden);
  await flying.animate([
    { transform: `${centered} rotateY(0deg)` },
    { transform: `translate(${revealedTarget.x}px,${revealedTarget.y}px) rotateY(90deg) scale(1.08)`, offset: .45 },
    { transform: revealedTransform }
  ], { duration: motion.matches ? 1 : game.golden ? 1300 : 900, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' }).finished;
  $('#redeem').disabled = false;
  $('#redeem').focus({ preventScroll: true });
}

$('#redeem').addEventListener('click', async () => {
  if (!state.active || $('#redeem').disabled) return;
  $('#redeem').disabled = true;
  const { card, index, flying } = state.active;
  const overlay = $('#reveal-overlay');
  const startTransform = getComputedStyle(flying).transform;
  const rect = card.getBoundingClientRect();
  const width = parseFloat(flying.style.width), height = parseFloat(flying.style.height);
  overlay.classList.add('is-returning');
  await flying.animate([
    { transform: startTransform, opacity: 1 },
    { transform: `translate(${rect.x - (width - rect.width) / 2}px,${rect.y - (height - rect.height) / 2}px) scale(${rect.width / width},${rect.height / height}) rotateY(180deg)`, opacity: 1 }
  ], { duration: motion.matches ? 1 : 850, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' }).finished;
  const game = games[index];
  card.classList.add('card-opened');
  card.innerHTML = `<div class="card-face"><img class="card-cover" src="${game.cover}" alt=""><span class="opened-shade"></span><span class="opened-check" aria-hidden="true">✓</span><span class="opened-label"><small>PRESENTE REVELADO</small>${game.name}</span></div>`;
  card.disabled = true;
  card.setAttribute('aria-label', `Presente ${index + 1} revelado: ${game.name}`);
  card.parentElement.classList.remove('is-away');
  state.opened.add(index);
  flying.remove(); overlay.hidden = true;
  document.body.style.overflow = '';
  document.querySelector('main').inert = false;
  $('.site-header').inert = false;
  $('.site-footer').inert = false;
  window.scrollTo({ top: restoreScroll, behavior: 'instant' });
  updateProgress();
  state.active = null; state.busy = false;
  const next = [...document.querySelectorAll('.cards-grid button')].find((button) => !button.disabled);
  (next || $('#finish')).focus({ preventScroll: true });
});

// A modal focus loop prevents keyboard navigation from reaching hidden screens.
document.addEventListener('keydown', (event) => {
  if ($('#reveal-overlay').hidden) return;
  if (event.key === 'Tab') {
    const available = [...$('#reveal-overlay').querySelectorAll('button:not(:disabled), a[href], iframe')].filter((el) => el.getClientRects().length);
    if (!available.length) { event.preventDefault(); $('#reveal-overlay').focus({ preventScroll: true }); return; }
    const first = available[0], last = available[available.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    if (!$('#redeem').disabled) $('#redeem').click();
  }
});
window.addEventListener('resize', () => {
  if (!state.active || !$('#reveal-overlay').classList.contains('is-revealed') || $('#redeem').disabled) return;
  const rect = $('#reveal-slot').getBoundingClientRect();
  const flying = state.active.flying;
  flying.getAnimations().forEach((animation) => animation.cancel());
  flying.style.width = `${rect.width}px`; flying.style.height = `${rect.height}px`;
  flying.style.transform = `translate(${rect.x}px,${rect.y}px) rotateY(180deg)`;
});

// Lightweight snow and celebration particles share a single animation loop.
const canvas = $('#snow');
const context = canvas.getContext('2d');
let snowflakes = [], particles = [], animationFrame = 0, lastTime = 0;
function sizeCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * ratio); canvas.height = Math.round(innerHeight * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  snowflakes = Array.from({ length: innerWidth < 760 ? 35 : 70 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: .5 + Math.random() * 1.6, speed: .18 + Math.random() * .45, phase: Math.random() * Math.PI * 2, opacity: .13 + Math.random() * .45 }));
}
function burst(x, y, golden = false) {
  if (motion.matches) return;
  for (let i = 0; i < (golden ? 190 : 80); i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = 1 + Math.random() * (golden ? 9 : 5);
    particles.push({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 2, life: 1, decay: .003 + Math.random() * .006, size: 1 + Math.random() * 3, rotation: Math.random() * 6.28, color: golden ? ['#ffe8a4','#d9a44b','#fff5d3'][i % 3] : ['#e8c986','#c54848','#9dc8ac'][i % 3] });
  }
}
function draw(time) {
  if (motion.matches || document.hidden) { animationFrame = 0; return; }
  const delta = Math.min((time - (lastTime || time)) / 16.67, 2); lastTime = time;
  context.clearRect(0, 0, innerWidth, innerHeight);
  for (const flake of snowflakes) {
    flake.y += flake.speed * delta;
    flake.x += Math.sin(time * .0003 + flake.phase) * .16 * delta;
    if (flake.y > innerHeight + 4) { flake.y = -4; flake.x = Math.random() * innerWidth; }
    context.fillStyle = `rgba(245,237,211,${flake.opacity})`;
    context.beginPath(); context.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2); context.fill();
  }
  for (const particle of particles) {
    particle.x += particle.vx * delta; particle.y += particle.vy * delta;
    particle.vy += .025 * delta; particle.vx *= .992; particle.life -= particle.decay * delta;
    context.save(); context.globalAlpha = Math.max(0, particle.life); context.fillStyle = particle.color;
    context.translate(particle.x, particle.y); context.rotate(particle.rotation + time * .001);
    context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 1.7); context.restore();
  }
  particles = particles.filter((particle) => particle.life > 0);
  animationFrame = requestAnimationFrame(draw);
}
function startSnow() { if (!animationFrame && !motion.matches && !document.hidden) { lastTime = 0; animationFrame = requestAnimationFrame(draw); } }
window.addEventListener('resize', sizeCanvas);
document.addEventListener('visibilitychange', startSnow);
motion.addEventListener('change', () => { if (motion.matches) context.clearRect(0, 0, innerWidth, innerHeight); else startSnow(); });
sizeCanvas(); startSnow(); renderCards(); writeGreeting();
