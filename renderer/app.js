'use strict';

(function () {
  const api = window.gameSpace;

  const state = {
    games: [],
    view: 'all',
    query: '',
    editing: null,
    editCover: null,
    editCoverKind: null
  };

  const LAUNCHABLE = ['exe', 'lnk', 'url'];
  const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];

  const els = {
    grid: document.getElementById('grid'),
    empty: document.getElementById('empty'),
    emptyTitle: document.getElementById('empty-title'),
    emptyText: document.getElementById('empty-text'),
    emptyAdd: document.getElementById('empty-add-btn'),
    search: document.getElementById('search'),
    addBtn: document.getElementById('add-btn'),
    countAll: document.getElementById('count-all'),
    countFav: document.getElementById('count-favorites'),
    countRecent: document.getElementById('count-recent'),
    dropOverlay: document.getElementById('drop-overlay'),
    backdrop: document.getElementById('modal-backdrop'),
    modalTitle: document.getElementById('modal-title'),
    modalClose: document.getElementById('modal-close'),
    coverPreview: document.getElementById('cover-preview'),
    coverChange: document.getElementById('cover-change'),
    coverRemove: document.getElementById('cover-remove'),
    fieldName: document.getElementById('field-name'),
    fieldPath: document.getElementById('field-path'),
    fieldArgs: document.getElementById('field-args'),
    fieldFav: document.getElementById('field-favorite'),
    deleteBtn: document.getElementById('delete-btn'),
    cancelBtn: document.getElementById('cancel-btn'),
    saveBtn: document.getElementById('save-btn'),
    toast: document.getElementById('toast'),
    heroEyebrow: document.getElementById('hero-eyebrow'),
    heroTitle: document.getElementById('hero-title'),
    heroSub: document.getElementById('hero-sub'),
    heroStats: document.getElementById('hero-stats'),
    heroSide: document.getElementById('hero-side'),
    sectionTitle: document.getElementById('section-title'),
    coverFind: document.getElementById('cover-find'),
    coverSearch: document.getElementById('cover-search'),
    coverQuery: document.getElementById('cover-query'),
    coverSearchGo: document.getElementById('cover-search-go'),
    coverSearchStatus: document.getElementById('cover-search-status'),
    coverResults: document.getElementById('cover-results')
  };

  let toastTimer = null;

  function toast(message, isError) {
    els.toast.textContent = message;
    els.toast.classList.toggle('is-error', Boolean(isError));
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 3200);
  }

  function extOf(p) {
    const m = /\.([a-z0-9]+)$/i.exec(p || '');
    return m ? m[1].toLowerCase() : '';
  }

  function initials(name) {
    const words = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function hashCode(text) {
    let h = 0;
    for (let i = 0; i < text.length; i++) {
      h = (h * 31 + text.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  var PASTEL_PAIRS = [
    ['#ff9ecd', '#b18cff'],
    ['#7dd3fc', '#818cf8'],
    ['#fbbf8c', '#f472b6'],
    ['#6ee7d8', '#7c8bff'],
    ['#f9a8d4', '#fcd34d'],
    ['#c4b5fd', '#f0abfc'],
    ['#93c5fd', '#a7f3d0'],
    ['#fda4af', '#c084fc']
  ];

  function fallbackGradient(name) {
    const h = hashCode(String(name || ''));
    const pair = PASTEL_PAIRS[h % PASTEL_PAIRS.length];
    const angle = 120 + (h % 60);
    return 'linear-gradient(' + angle + 'deg, ' + pair[0] + ', ' + pair[1] + ')';
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 5) return 'Good night';
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    if (hour < 22) return 'Good evening';
    return 'Good night';
  }

  function formatPlayed(iso) {
    if (!iso) return 'Never played';
    const then = new Date(iso);
    if (isNaN(then.getTime())) return 'Never played';
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfThen = new Date(then.getFullYear(), then.getMonth(), then.getDate());
    const days = Math.round((startOfToday - startOfThen) / 86400000);
    if (days <= 0) return 'Played today';
    if (days === 1) return 'Played yesterday';
    if (days < 7) return 'Played ' + days + ' days ago';
    return 'Played ' + then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function makeCover(game) {
    const cover = document.createElement('div');
    cover.className = 'cover';
    if (game.cover) {
      if (game.coverKind === 'icon') {
        // Blurred, enlarged copy of the icon as an ambient backdrop.
        cover.classList.add('has-ambient');
        const ambient = document.createElement('img');
        ambient.className = 'cover-ambient';
        ambient.src = game.cover;
        ambient.alt = '';
        ambient.draggable = false;
        cover.appendChild(ambient);
      }
      const img = document.createElement('img');
      img.src = game.cover;
      img.alt = '';
      img.draggable = false;
      if (game.coverKind === 'icon') img.className = 'icon-cover';
      cover.appendChild(img);
    } else {
      const fb = document.createElement('div');
      fb.className = 'cover-fallback';
      fb.style.background = fallbackGradient(game.name);
      fb.textContent = initials(game.name);
      cover.appendChild(fb);
    }
    return cover;
  }

  function visibleGames() {
    const q = state.query.trim().toLowerCase();
    let list = state.games.slice();
    if (state.view === 'favorites') list = list.filter((g) => g.favorite);
    if (state.view === 'recent') list = list.filter((g) => g.lastPlayed);
    if (q) list = list.filter((g) => g.name.toLowerCase().includes(q));
    const sort = state.view === 'recent' ? 'recent' : document.getElementById('sort').value;
    if (sort === 'recent') {
      list.sort((a, b) => String(b.lastPlayed || '').localeCompare(String(a.lastPlayed || '')));
    } else if (sort === 'time') {
      list.sort((a, b) => (b.playSeconds || 0) - (a.playSeconds || 0));
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    }
    return list;
  }

  function setHeroArt() {
    const top = state.games.filter((g) => g.coverKind === 'art')
      .sort((x, y) => String(y.lastPlayed || '').localeCompare(String(x.lastPlayed || '')))[0];
    const hero = document.getElementById('hero');
    if (top) hero.style.setProperty('--hero-art', 'url("' + top.cover + '")');
    else hero.style.removeProperty('--hero-art');
  }

  function tiltCards() {
    const grid = document.getElementById('grid');
    grid.addEventListener('pointermove', (ev) => {
      const card = ev.target.closest('.card');
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--ry', ((ev.clientX - box.left) / box.width - 0.5) * 12 + 'deg');
      card.style.setProperty('--rx', (0.5 - (ev.clientY - box.top) / box.height) * 12 + 'deg');
    });
  }

  function renderHero() {
    setHeroArt();
    const total = state.games.length;
    const favs = state.games.filter((g) => g.favorite).length;
    const played = state.games.filter((g) => g.lastPlayed);

    els.heroEyebrow.textContent = total === 0 ? 'Welcome to Game Space' : 'Welcome back';
    els.heroTitle.textContent = greeting() + ', Ali';
    els.heroSub.textContent =
      total === 0
        ? 'Add your first game from your PC and it will live here.'
        : 'Pick up where you left off.';

    els.heroStats.replaceChildren();
    const chips = [
      total + (total === 1 ? ' game' : ' games'),
      favs + (favs === 1 ? ' favourite' : ' favourites'),
      played.length + ' played'
    ];
    for (const text of chips) {
      const chip = document.createElement('span');
      chip.className = 'stat-chip';
      chip.textContent = text;
      els.heroStats.appendChild(chip);
    }

    els.heroSide.replaceChildren();
    if (played.length === 0) {
      const note = document.createElement('div');
      note.className = 'continue-empty';
      note.textContent = total === 0
        ? 'Your covers, favourites and one-click Play will show up right here.'
        : 'Play a game and it will appear here for a quick restart.';
      els.heroSide.appendChild(note);
      return;
    }

    played.sort((a, b) => String(b.lastPlayed).localeCompare(String(a.lastPlayed)));
    const game = played[0];

    const card = document.createElement('div');
    card.className = 'continue-card';

    const cover = document.createElement('div');
    cover.className = 'continue-cover';
    if (game.cover) {
      if (game.coverKind === 'icon') {
        const ambient = document.createElement('img');
        ambient.className = 'cover-ambient';
        ambient.src = game.cover;
        ambient.alt = '';
        cover.appendChild(ambient);
      }
      const img = document.createElement('img');
      img.src = game.cover;
      img.alt = '';
      if (game.coverKind === 'icon') img.className = 'icon-cover';
      cover.appendChild(img);
    } else {
      const fb = document.createElement('div');
      fb.className = 'cover-fallback';
      fb.style.background = fallbackGradient(game.name);
      fb.textContent = initials(game.name);
      cover.appendChild(fb);
    }

    const info = document.createElement('div');
    info.className = 'continue-info';
    const label = document.createElement('p');
    label.className = 'continue-label';
    label.textContent = 'Continue playing';
    const name = document.createElement('p');
    name.className = 'continue-name';
    name.textContent = game.name;
    const meta = document.createElement('p');
    meta.className = 'continue-meta';
    meta.textContent = [formatPlayed(game.lastPlayed) + (game.playCount > 1 ? ' \u00b7 ' + game.playCount + ' plays' : ''), playTime(game.playSeconds)].filter(Boolean).join(' \u00b7 ');
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'continue-play';
    play.textContent = 'Play';
    play.addEventListener('click', () => playGame(game));

    info.appendChild(label);
    info.appendChild(name);
    info.appendChild(meta);
    info.appendChild(play);

    card.appendChild(cover);
    card.appendChild(info);
    els.heroSide.appendChild(card);
  }

  function render() {
    els.countAll.textContent = String(state.games.length);
    els.countFav.textContent = String(state.games.filter((g) => g.favorite).length);
    els.countRecent.textContent = String(state.games.filter((g) => g.lastPlayed).length);

    const viewTitle = state.view === 'favorites' ? 'Favourites' : state.view === 'recent' ? 'Recently played' : 'All games';
    els.sectionTitle.textContent = viewTitle;
    renderHero();

    const list = visibleGames();
    els.grid.replaceChildren();

    if (list.length === 0) {
      els.empty.classList.remove('hidden');
      els.grid.classList.add('hidden');
      if (state.games.length === 0) {
        els.emptyTitle.textContent = 'Your library is empty';
        els.emptyText.textContent = 'Add a game from your PC and it will show up here, ready to launch with one click.';
        els.emptyAdd.classList.remove('hidden');
      } else if (state.query.trim()) {
        els.emptyTitle.textContent = 'No games match that search';
        els.emptyText.textContent = 'Try a different name, or clear the search box.';
        els.emptyAdd.classList.add('hidden');
      } else if (state.view === 'favorites') {
        els.emptyTitle.textContent = 'No favourites yet';
        els.emptyText.textContent = 'Tap the star on a game card to keep it here.';
        els.emptyAdd.classList.add('hidden');
      } else {
        els.emptyTitle.textContent = 'Nothing played yet';
        els.emptyText.textContent = 'Launch a game and it will show up here for quick access.';
        els.emptyAdd.classList.add('hidden');
      }
      return;
    }

    els.empty.classList.add('hidden');
    els.grid.classList.remove('hidden');

    for (const game of list) {
      els.grid.appendChild(buildCard(game));
    }
  }

  function buildCard(game) {
    const card = document.createElement('article');
    card.className = 'card';
    card.setAttribute('role', 'listitem');

    const cover = makeCover(game);

    const fav = document.createElement('button');
    fav.type = 'button';
    fav.className = 'fav-btn' + (game.favorite ? ' is-fav' : '');
    fav.title = game.favorite ? 'Remove from favourites' : 'Add to favourites';
    fav.setAttribute('aria-label', fav.title);
    fav.textContent = game.favorite ? '\u2605' : '\u2606';
    fav.addEventListener('click', (ev) => {
      ev.stopPropagation();
      toggleFavorite(game);
    });
    cover.appendChild(fav);

    const overlay = document.createElement('div');
    overlay.className = 'cover-overlay';
    const actions = document.createElement('div');
    actions.className = 'overlay-actions';
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'play-btn';
    play.textContent = 'Play';
    play.addEventListener('click', (ev) => {
      ev.stopPropagation();
      playGame(game);
    });
    const bgBtn = document.createElement('button');
    bgBtn.type = 'button';
    bgBtn.className = 'bg-btn';
    bgBtn.title = 'Change background';
    bgBtn.setAttribute('aria-label', 'Change background');
    bgBtn.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';
    bgBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      quickChangeBackground(game);
    });
    actions.appendChild(play);
    actions.appendChild(bgBtn);
    overlay.appendChild(actions);
    cover.appendChild(overlay);

    const info = document.createElement('div');
    info.className = 'card-info';
    info.addEventListener('click', () => openEdit(game));

    const name = document.createElement('div');
    name.className = 'card-name';
    name.textContent = game.name;
    name.title = game.name;

    const meta = document.createElement('div');
    meta.className = 'card-meta';
    meta.textContent = [formatPlayed(game.lastPlayed), playTime(game.playSeconds)].filter(Boolean).join(' \u00b7 ');

    info.appendChild(name);
    info.appendChild(meta);

    card.appendChild(cover);
    card.appendChild(info);
    return card;
  }

  async function toggleFavorite(game) {
    const res = await api.updateGame(game.id, { favorite: !game.favorite });
    if (!res.ok) return toast(res.error || 'Could not update the game.', true);
    replaceGame(res.game);
  }

  async function playGame(game) {
    const res = await api.launchGame(game.id);
    if (!res.ok) return toast(res.error || 'Could not launch the game.', true);
    const fresh = await api.listGames();
    state.games = fresh;
    render();
    toast('Launching ' + game.name);
  }

  function replaceGame(updated) {
    const index = state.games.findIndex((g) => g.id === updated.id);
    if (index === -1) state.games.push(updated);
    else state.games[index] = updated;
    render();
  }

  async function addFromDialog() {
    const res = await api.addGameFromDialog();
    if (!res.ok) return toast(res.error || 'Could not add the game.', true);
    if (res.canceled) return;
    state.games.push(res.game);
    state.view = 'all';
    syncNav();
    render();
    toast('Added ' + res.game.name);
  }

  function syncNav() {
    for (const btn of document.querySelectorAll('.nav-item')) {
      btn.classList.toggle('is-active', btn.dataset.view === state.view);
    }
  }

  function openEdit(game) {
    resetCoverSearch();
    state.editing = game;
    state.editCover = game.cover || null;
    state.editCoverKind = game.coverKind || null;
    els.modalTitle.textContent = 'Edit game';
    els.fieldName.value = game.name;
    els.fieldPath.value = game.path;
    els.fieldArgs.value = game.args || '';
    els.fieldFav.checked = Boolean(game.favorite);
    renderCoverPreview();
    els.backdrop.classList.remove('hidden');
    els.fieldName.focus();
    els.fieldName.select();
  }

  function closeEdit() {
    state.editing = null;
    state.editCover = null;
    state.editCoverKind = null;
    els.backdrop.classList.add('hidden');
  }

  function renderCoverPreview() {
    els.coverPreview.replaceChildren();
    if (state.editCover) {
      const img = document.createElement('img');
      img.src = state.editCover;
      img.alt = '';
      if (state.editCoverKind === 'icon') img.className = 'icon-cover';
      els.coverPreview.appendChild(img);
    } else if (state.editing) {
      const fb = document.createElement('div');
      fb.className = 'cover-fallback';
      fb.style.background = fallbackGradient(state.editing.name);
      fb.textContent = initials(state.editing.name);
      els.coverPreview.appendChild(fb);
    }
    els.coverRemove.classList.toggle('hidden', !state.editCover);
  }

  async function saveEdit() {
    if (!state.editing) return;
    const name = els.fieldName.value.trim();
    if (!name) return toast('The game name cannot be empty.', true);
    const patch = {
      name,
      args: els.fieldArgs.value,
      favorite: els.fieldFav.checked,
      cover: state.editCover,
      coverKind: state.editCoverKind
    };
    const res = await api.updateGame(state.editing.id, patch);
    if (!res.ok) return toast(res.error || 'Could not save the changes.', true);
    replaceGame(res.game);
    closeEdit();
    toast('Saved ' + res.game.name);
  }

  async function deleteEditing() {
    if (!state.editing) return;
    const game = state.editing;
    if (!window.confirm('Remove "' + game.name + '" from your library?\nThe game files on your PC stay where they are.')) {
      return;
    }
    const res = await api.removeGame(game.id);
    if (!res.ok) return toast('Could not remove the game.', true);
    state.games = state.games.filter((g) => g.id !== game.id);
    closeEdit();
    render();
    toast('Removed ' + game.name);
  }

  async function quickChangeBackground(game) {
    const res = await api.pickCover();
    if (!res.ok) return toast(res.error || 'Could not use that image.', true);
    if (res.canceled) return;
    const saved = await api.updateGame(game.id, { cover: res.cover, coverKind: 'art' });
    if (!saved.ok) return toast(saved.error || 'Could not save the background.', true);
    replaceGame(saved.game);
    toast('Background updated');
  }

  function resetCoverSearch() {
    els.coverSearch.classList.add('hidden');
    els.coverResults.replaceChildren();
    els.coverSearchStatus.textContent = '';
  }

  function setCoverFromSearch(cover) {
    state.editCover = cover;
    state.editCoverKind = 'art';
    renderCoverPreview();
  }

  async function searchOnlineCovers() {
    const query = els.coverQuery.value.trim() || (state.editing && state.editing.name) || '';
    if (!query) {
      els.coverSearchStatus.textContent = 'Type a game name to search for.';
      return;
    }
    els.coverSearch.classList.remove('hidden');
    els.coverResults.replaceChildren();
    els.coverSearchStatus.textContent = 'Searching the web for "' + query + '"\u2026';
    const editing = state.editing;
    const res = await api.searchOnlineCovers(query);
    if (state.editing !== editing) return;
    if (!res.ok) {
      els.coverSearchStatus.textContent = 'Could not reach the background search (' + (res.error || 'error') + '). Check your connection and try again.';
      return;
    }
    const results = res.results || [];
    if (results.length === 0) {
      els.coverSearchStatus.textContent = 'No games found with that name. Try the full title.';
      return;
    }
    els.coverSearchStatus.textContent = 'Pick a background for "' + query + '":';
    for (const item of results) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cover-result';
      btn.title = item.name;
      const thumb = document.createElement('img');
      thumb.src = item.thumbUrl;
      thumb.alt = '';
      thumb.loading = 'lazy';
      const label = document.createElement('span');
      label.textContent = item.name;
      btn.appendChild(thumb);
      btn.appendChild(label);
      btn.addEventListener('click', async () => {
        els.coverSearchStatus.textContent = 'Downloading the background for ' + item.name + '\u2026';
        let fetched = await api.fetchSteamCover(item.appId);
        if (!fetched.ok) fetched = await api.fetchCoverUrl(item.thumbUrl);
        if (state.editing !== editing) return;
        if (!fetched.ok) {
          els.coverSearchStatus.textContent = 'That background could not be downloaded. Pick another one.';
          return;
        }
        setCoverFromSearch(fetched.cover);
        els.coverSearchStatus.textContent = 'Background set to ' + item.name + '. Press Save to keep it, or pick another.';
      });
      els.coverResults.appendChild(btn);
    }
    // The best match comes first: apply it right away.
    els.coverResults.firstElementChild.click();
  }

  function openGoogleImages() {
    const query = els.coverQuery.value.trim() || (state.editing && state.editing.name) || '';
    if (!query) return;
    api.openGoogleImages(query);
    els.coverSearchStatus.textContent = 'Save the picture you like, then drag the file onto this window.';
  }

  async function changeCover() {
    const res = await api.pickCover();
    if (!res.ok) return toast(res.error || 'Could not use that image.', true);
    if (res.canceled) return;
    state.editCover = res.cover;
    state.editCoverKind = 'art';
    renderCoverPreview();
  }

  function removeCover() {
    state.editCover = null;
    state.editCoverKind = null;
    renderCoverPreview();
  }

  // ---- drag and drop ----

  function isFileDrag(ev) {
    const dt = ev.dataTransfer;
    if (!dt) return false;
    return Array.from(dt.types || []).indexOf('Files') !== -1;
  }

  async function handleDrop(ev) {
    ev.preventDefault();
    els.dropOverlay.classList.add('hidden');
    const files = Array.from((ev.dataTransfer && ev.dataTransfer.files) || []);
    if (files.length === 0) return;

    for (const file of files) {
      const filePath = api.pathForFile(file);
      if (!filePath) continue;
      const ext = extOf(filePath);
      if (IMAGE_EXT.indexOf(ext) !== -1 && state.editing) {
        const res = await api.coverFromFile(filePath);
        if (res.ok) {
          state.editCover = res.cover;
          state.editCoverKind = 'art';
          renderCoverPreview();
          toast('Cover updated');
        } else {
          toast(res.error || 'Could not read that image.', true);
        }
        continue;
      }
      if (LAUNCHABLE.indexOf(ext) === -1) {
        toast('Only .exe, .lnk and .url files can be added as games.', true);
        continue;
      }
      const res = await api.addGame({ path: filePath });
      if (!res.ok) {
        toast(res.error || 'Could not add the game.', true);
        continue;
      }
      state.games.push(res.game);
      toast('Added ' + res.game.name);
    }
    render();
  }

  async function fillMissingCovers() {
    for (const game of state.games.filter((g) => g.coverKind !== 'art')) {
      const res = await api.autoCover(game.id);
      if (res.ok) {
        replaceGame(res.game);
        render();
      }
    }
  }

  function playTime(seconds) {
    if (!seconds || seconds < 60) return '';
    return seconds < 3600 ? Math.floor(seconds / 60) + ' min played' : (seconds / 3600).toFixed(1) + ' h played';
  }

  function setupViewControls() {
    const sort = document.getElementById('sort');
    const size = document.getElementById('size');
    const load = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch (_) { return fallback; } };
    const keep = (key, value) => { try { localStorage.setItem(key, value); } catch (_) { /* not saved */ } };
    const applySize = () => document.documentElement.style.setProperty('--card-min', size.value + 'px');
    sort.value = load('sort', 'name');
    size.value = load('size', '196');
    applySize();
    sort.addEventListener('change', () => { keep('sort', sort.value); render(); });
    size.addEventListener('input', () => { keep('size', size.value); applySize(); });
    api.onGameUpdated(replaceGame);
  }

  // ---- wiring ----

  async function init() {
    setupViewControls();
    tiltCards();
    state.games = await api.listGames();
    render();
    fillMissingCovers();

    els.addBtn.addEventListener('click', addFromDialog);
    document.getElementById('cover-google').addEventListener('click', openGoogleImages);
    els.emptyAdd.addEventListener('click', addFromDialog);

    els.search.addEventListener('input', () => {
      state.query = els.search.value;
      render();
    });

    for (const btn of document.querySelectorAll('.nav-item')) {
      btn.addEventListener('click', () => {
        state.view = btn.dataset.view;
        syncNav();
        render();
      });
    }

    els.modalClose.addEventListener('click', closeEdit);
    els.cancelBtn.addEventListener('click', closeEdit);
    els.saveBtn.addEventListener('click', saveEdit);
    els.deleteBtn.addEventListener('click', deleteEditing);
    els.coverChange.addEventListener('click', changeCover);
    els.coverRemove.addEventListener('click', removeCover);
    els.coverFind.addEventListener('click', () => {
      const show = els.coverSearch.classList.contains('hidden');
      if (show) {
        els.coverQuery.value = els.fieldName.value.trim();
        els.coverSearch.classList.remove('hidden');
        els.coverQuery.focus();
        els.coverQuery.select();
        if (els.coverQuery.value) searchOnlineCovers();
      } else {
        resetCoverSearch();
      }
    });
    els.coverSearchGo.addEventListener('click', searchOnlineCovers);
    els.coverQuery.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        searchOnlineCovers();
      }
    });
    els.backdrop.addEventListener('click', (ev) => {
      if (ev.target === els.backdrop) closeEdit();
    });
    els.fieldName.addEventListener('input', () => {
      if (state.editing && !state.editCover) {
        state.editing = { ...state.editing, name: els.fieldName.value };
        renderCoverPreview();
      }
    });
    els.fieldArgs.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') saveEdit();
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (!els.backdrop.classList.contains('hidden')) closeEdit();
      }
      if (ev.key === 'Enter' && state.editing && document.activeElement === els.fieldName) saveEdit();
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'f') {
        ev.preventDefault();
        els.search.focus();
        els.search.select();
      }
    });

    window.addEventListener('dragenter', (ev) => {
      if (isFileDrag(ev)) {
        ev.preventDefault();
        els.dropOverlay.classList.remove('hidden');
      }
    });
    window.addEventListener('dragover', (ev) => {
      if (isFileDrag(ev)) ev.preventDefault();
    });
    window.addEventListener('dragleave', (ev) => {
      if (ev.relatedTarget === null) els.dropOverlay.classList.add('hidden');
    });
    window.addEventListener('drop', handleDrop);
  }

  init().catch((err) => {
    console.error(err);
    toast('Could not load your library.', true);
  });
})();
