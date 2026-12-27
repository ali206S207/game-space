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

  const LAUNCHABLE = ['exe', 'bat', 'cmd', 'lnk', 'url'];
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
    toast: document.getElementById('toast')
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

  function fallbackGradient(name) {
    const h = hashCode(String(name || ''));
    const a = h % 360;
    const b = (a + 55 + (h % 40)) % 360;
    return 'linear-gradient(135deg, hsl(' + a + ' 58% 34%), hsl(' + b + ' 62% 26%))';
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
    if (state.view === 'recent') {
      list.sort((a, b) => String(b.lastPlayed).localeCompare(String(a.lastPlayed)));
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    }
    return list;
  }

  function render() {
    els.countAll.textContent = String(state.games.length);
    els.countFav.textContent = String(state.games.filter((g) => g.favorite).length);
    els.countRecent.textContent = String(state.games.filter((g) => g.lastPlayed).length);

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
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'play-btn';
    play.textContent = 'Play';
    play.addEventListener('click', (ev) => {
      ev.stopPropagation();
      playGame(game);
    });
    overlay.appendChild(play);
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
    meta.textContent = formatPlayed(game.lastPlayed);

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
        toast('Only .exe, .bat, .cmd, .lnk and .url files can be added as games.', true);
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

  // ---- wiring ----

  async function init() {
    state.games = await api.listGames();
    render();

    els.addBtn.addEventListener('click', addFromDialog);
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
