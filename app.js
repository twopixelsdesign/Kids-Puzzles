/* Kids Puzzle Game - app.js */
(function () {
  const imageInput = document.getElementById('imageInput');
  const piecesSelect = document.getElementById('piecesSelect');
  const newGameBtn = document.getElementById('newGameBtn');
  const shuffleBtn = document.getElementById('shuffleBtn');
  const previewBtn = document.getElementById('previewBtn');
  const musicBtn = document.getElementById('musicBtn');
  const boardEl = document.getElementById('board');
  const trayEl = document.getElementById('tray');
  const movesEl = document.getElementById('moves');
  const timeEl = document.getElementById('time');
  const previewOverlay = document.getElementById('previewOverlay');
  const previewImage = document.getElementById('previewImage');
  const closePreviewBtn = document.getElementById('closePreviewBtn');
  const winOverlay = document.getElementById('winOverlay');
  const winMoves = document.getElementById('winMoves');
  const winTime = document.getElementById('winTime');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const keepPlayingBtn = document.getElementById('keepPlayingBtn');

  const state = {
    image: null, // HTMLImageElement
    imageUrl: null,
    gridRows: 4,
    gridCols: 4,
    pieceCount: 16,
    pieces: [], // { id, correctIndex, currentIndex: null | index, imgDataUrl }
    selectedPieceId: null,
    moves: 0,
    seconds: 0,
    timerHandle: null,
    isPlaying: false,
    audio: null,
    audioOn: true,
    dragInfo: null, // { pieceId, source: 'tray'|'board', originIndex?: number }
  };

  function setupAudio() {
    if (state.audio) return;
    state.audio = new Audio();
    // Royalty-free gentle loop (small inline data would be too big). Use an online file.
    state.audio.src = 'https://cdn.pixabay.com/audio/2023/03/22/audio_30d130a4de.mp3';
    state.audio.loop = true;
    state.audio.volume = 0.25;
    const canPlayHandler = () => {
      if (state.audioOn) tryPlayAudio();
      state.audio.removeEventListener('canplay', canPlayHandler);
    };
    state.audio.addEventListener('canplay', canPlayHandler);
    document.addEventListener('click', tryPlayAudioOnce, { once: true });
  }

  function tryPlayAudioOnce() {
    if (!state.audio) return;
    tryPlayAudio();
  }

  function tryPlayAudio() {
    if (!state.audio || !state.audioOn) return;
    state.audio
      .play()
      .catch(() => {
        // Autoplay restriction; will try again on next user gesture
      });
  }

  function stopAudio() {
    if (state.audio) {
      state.audio.pause();
      state.audio.currentTime = 0;
    }
  }

  function setMusicButton() {
    musicBtn.textContent = state.audioOn ? 'Music: On' : 'Music: Off';
    musicBtn.classList.toggle('on', state.audioOn);
    musicBtn.classList.toggle('off', !state.audioOn);
    musicBtn.setAttribute('aria-pressed', String(state.audioOn));
  }

  function resetGameStats() {
    state.moves = 0;
    state.seconds = 0;
    updateStats();
    clearInterval(state.timerHandle);
    state.timerHandle = null;
  }

  function startTimer() {
    if (state.timerHandle) return;
    state.timerHandle = setInterval(() => {
      state.seconds += 1;
      updateStats();
    }, 1000);
  }

  function formatTime(seconds) {
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function updateStats() {
    movesEl.textContent = String(state.moves);
    timeEl.textContent = formatTime(state.seconds);
  }

  function chooseGrid(pieceCount) {
    // Prefer square-ish grids; for 4,8,12,16,20 – define specific layouts:
    switch (pieceCount) {
      case 4: return { rows: 2, cols: 2 };
      case 8: return { rows: 2, cols: 4 };
      case 12: return { rows: 3, cols: 4 };
      case 16: return { rows: 4, cols: 4 };
      case 20: return { rows: 4, cols: 5 };
      default: return { rows: 4, cols: 4 };
    }
  }

  function createBoardGrid(rows, cols) {
    boardEl.innerHTML = '';
    boardEl.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    boardEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

    sizeBoardToViewport(rows, cols);

    const total = rows * cols;
    for (let i = 0; i < total; i++) {
      const slot = document.createElement('div');
      slot.className = 'board-slot';
      slot.setAttribute('role', 'gridcell');
      slot.dataset.index = String(i);
      slot.addEventListener('click', () => placeSelectedPiece(i));
      // DnD targets
      slot.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      });
      slot.addEventListener('dragenter', () => slot.classList.add('highlight'));
      slot.addEventListener('dragleave', () => slot.classList.remove('highlight'));
      slot.addEventListener('drop', (e) => {
        e.preventDefault();
        slot.classList.remove('highlight');
        const pieceId = (e.dataTransfer && e.dataTransfer.getData('text/plain')) || (state.dragInfo && state.dragInfo.pieceId);
        if (!pieceId) return;
        handleDropOnSlot(pieceId, i);
      });
      boardEl.appendChild(slot);
    }
  }

  function sizeBoardToViewport(rows, cols) {
    const boardPanel = boardEl.closest('.board-panel');
    if (!boardPanel) return;
    const header = boardPanel.querySelector('.board-header');

    const panelStyles = getComputedStyle(boardPanel);
    const paddingY = parseFloat(panelStyles.paddingTop) + parseFloat(panelStyles.paddingBottom);
    const paddingX = parseFloat(panelStyles.paddingLeft) + parseFloat(panelStyles.paddingRight);
    const headerH = header ? header.getBoundingClientRect().height : 0;

    const panelRect = boardPanel.getBoundingClientRect();
    const availableHeight = panelRect.height - paddingY - headerH - 8; // some gap
    const availableWidth = panelRect.width - paddingX;

    const boardStyles = getComputedStyle(boardEl);
    const boardPad = parseFloat(boardStyles.paddingLeft) + parseFloat(boardStyles.paddingRight); // total X
    const boardPadY = parseFloat(boardStyles.paddingTop) + parseFloat(boardStyles.paddingBottom);
    const gap = parseFloat(boardStyles.gap) || 0;

    // Max cell size constrained by available width and height
    const maxCellByWidth = Math.floor((availableWidth - boardPad - (cols - 1) * gap) / cols);
    const maxCellByHeight = Math.floor((availableHeight - boardPadY - (rows - 1) * gap) / rows);
    const cell = Math.max(20, Math.min(maxCellByWidth, maxCellByHeight));

    const widthPx = boardPad + cols * cell + (cols - 1) * gap;
    const heightPx = boardPadY + rows * cell + (rows - 1) * gap;

    boardEl.style.width = `${widthPx}px`;
    boardEl.style.height = `${heightPx}px`;
  }

  window.addEventListener('resize', () => sizeBoardToViewport(state.gridRows, state.gridCols));
  window.addEventListener('orientationchange', () => sizeBoardToViewport(state.gridRows, state.gridCols));

  function renderBoardSlot(index) {
    const slotEl = boardEl.querySelector(`.board-slot[data-index="${index}"]`);
    if (!slotEl) return;
    slotEl.innerHTML = '';
    const piece = state.pieces.find((p) => p.currentIndex === index);
    if (!piece) return;
    const img = document.createElement('img');
    img.src = piece.imgDataUrl;
    img.className = 'piece-img';
    img.draggable = true;
    img.addEventListener('dragstart', (e) => onBoardPieceDragStart(e, index, piece.id));
    slotEl.appendChild(img);
  }

  function createTray() {
    trayEl.innerHTML = '';
    for (const piece of state.pieces) {
      const tile = document.createElement('div');
      tile.className = 'tray-piece';
      tile.dataset.id = piece.id;
      tile.setAttribute('role', 'listitem');

      const img = document.createElement('img');
      img.src = piece.imgDataUrl;
      img.className = 'piece-img';
      img.draggable = false;

      tile.appendChild(img);
      tile.addEventListener('click', () => selectPiece(piece.id));
      // DnD source from tray
      tile.setAttribute('draggable', 'true');
      tile.addEventListener('dragstart', (e) => onTrayPieceDragStart(e, piece.id, tile));
      tile.addEventListener('dragend', () => tile.classList.remove('dragging'));
      trayEl.appendChild(tile);
    }
  }

  function selectPiece(pieceId) {
    state.selectedPieceId = pieceId;
    const tiles = trayEl.querySelectorAll('.tray-piece');
    tiles.forEach((t) => t.classList.toggle('selected', t.dataset.id === String(pieceId)));
  }

  function placeSelectedPiece(boardIndex) {
    if (state.selectedPieceId == null) return;
    const piece = state.pieces.find((p) => p.id === state.selectedPieceId);
    if (!piece) return;

    const slotEl = boardEl.querySelector(`.board-slot[data-index="${boardIndex}"]`);
    if (!slotEl) return;

    const existingPieceAtIndex = state.pieces.find((p) => p.currentIndex === boardIndex);
    if (existingPieceAtIndex) {
      // Move existing back to tray
      existingPieceAtIndex.currentIndex = null;
    }

    piece.currentIndex = boardIndex;
    renderBoardSlot(boardIndex);

    state.moves += 1;
    updateStats();
    refillTray();
    checkWin();
  }

  function refillTray() {
    // Show only pieces not on board
    trayEl.innerHTML = '';
    for (const piece of state.pieces) {
      if (piece.currentIndex == null) {
        const tile = document.createElement('div');
        tile.className = 'tray-piece';
        tile.dataset.id = piece.id;

        const img = document.createElement('img');
        img.src = piece.imgDataUrl;
        img.className = 'piece-img';
        img.draggable = false;

        tile.appendChild(img);
        tile.addEventListener('click', () => selectPiece(piece.id));
        tile.setAttribute('draggable', 'true');
        tile.addEventListener('dragstart', (e) => onTrayPieceDragStart(e, piece.id, tile));
        tile.addEventListener('dragend', () => tile.classList.remove('dragging'));
        trayEl.appendChild(tile);
      }
    }

    // Restore selected highlight if still in tray
    const tiles = trayEl.querySelectorAll('.tray-piece');
    tiles.forEach((t) => t.classList.toggle('selected', t.dataset.id === String(state.selectedPieceId)));
  }

  function onTrayPieceDragStart(e, pieceId, tileEl) {
    state.dragInfo = { pieceId, source: 'tray' };
    if (e.dataTransfer) {
      e.dataTransfer.setData('text/plain', pieceId);
      e.dataTransfer.effectAllowed = 'move';
    }
    tileEl.classList.add('dragging');
  }

  function onBoardPieceDragStart(e, originIndex, pieceId) {
    state.dragInfo = { pieceId, source: 'board', originIndex };
    if (e.dataTransfer) {
      e.dataTransfer.setData('text/plain', pieceId);
      e.dataTransfer.effectAllowed = 'move';
    }
  }

  function handleDropOnSlot(pieceId, targetIndex) {
    const piece = state.pieces.find((p) => p.id === pieceId);
    if (!piece) return;

    const origin = state.dragInfo && state.dragInfo.source === 'board' ? state.dragInfo.originIndex : null;
    const targetExisting = state.pieces.find((p) => p.currentIndex === targetIndex);

    if (origin != null) {
      // Dragging from board
      if (targetExisting && targetExisting.id !== piece.id) {
        // Swap pieces
        targetExisting.currentIndex = origin;
        piece.currentIndex = targetIndex;
        renderBoardSlot(origin);
        renderBoardSlot(targetIndex);
      } else {
        // Move piece to target
        piece.currentIndex = targetIndex;
        renderBoardSlot(origin);
        renderBoardSlot(targetIndex);
      }
    } else {
      // From tray
      if (targetExisting) {
        // Put existing back to tray
        targetExisting.currentIndex = null;
      }
      piece.currentIndex = targetIndex;
      renderBoardSlot(targetIndex);
    }

    state.moves += 1;
    updateStats();
    refillTray();
    checkWin();
    state.dragInfo = null;
  }

  // Allow dropping pieces back to tray
  trayEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  });
  trayEl.addEventListener('drop', (e) => {
    e.preventDefault();
    const pieceId = (e.dataTransfer && e.dataTransfer.getData('text/plain')) || (state.dragInfo && state.dragInfo.pieceId);
    if (!pieceId) return;
    handleDropOnTray(pieceId);
  });

  function handleDropOnTray(pieceId) {
    const piece = state.pieces.find((p) => p.id === pieceId);
    if (!piece) return;
    const origin = state.dragInfo && state.dragInfo.source === 'board' ? state.dragInfo.originIndex : null;
    if (origin != null) {
      piece.currentIndex = null;
      renderBoardSlot(origin);
      state.moves += 1;
      updateStats();
      refillTray();
    }
    state.dragInfo = null;
  }

  function shufflePieces() {
    const pieceIds = state.pieces.map((p) => p.id);
    for (let i = pieceIds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pieceIds[i];
      pieceIds[i] = pieceIds[j];
      pieceIds[j] = tmp;
    }
    // Put all pieces back to tray in shuffled order
    for (const p of state.pieces) p.currentIndex = null;
    state.selectedPieceId = null;
    trayEl.innerHTML = '';
    for (const id of pieceIds) {
      const piece = state.pieces.find((p) => p.id === id);
      const tile = document.createElement('div');
      tile.className = 'tray-piece';
      tile.dataset.id = piece.id;

      const img = document.createElement('img');
      img.src = piece.imgDataUrl;
      img.className = 'piece-img';
      img.draggable = false;

      tile.appendChild(img);
      tile.addEventListener('click', () => selectPiece(piece.id));
      tile.setAttribute('draggable', 'true');
      tile.addEventListener('dragstart', (e) => onTrayPieceDragStart(e, piece.id, tile));
      tile.addEventListener('dragend', () => tile.classList.remove('dragging'));
      trayEl.appendChild(tile);
    }
    // Clear board UI
    const slots = boardEl.querySelectorAll('.board-slot');
    slots.forEach((slot) => (slot.innerHTML = ''));
  }

  function checkWin() {
    const allPlaced = state.pieces.every((p) => p.currentIndex != null);
    if (!allPlaced) return;
    const allCorrect = state.pieces.every((p) => p.currentIndex === p.correctIndex);
    if (allCorrect) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
      winMoves.textContent = String(state.moves);
      winTime.textContent = formatTime(state.seconds);
      winOverlay.hidden = false;
    }
  }

  function openPreview() {
    if (!state.imageUrl) return;
    previewImage.src = state.imageUrl;
    previewOverlay.hidden = false;
  }

  function closePreview() {
    previewOverlay.hidden = true;
  }

  function onFileChange(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function setImageFromFile(file) {
    const dataUrl = await onFileChange(file);
    return setImageFromDataUrl(dataUrl);
  }

  function setImageFromDataUrl(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        state.image = img;
        state.imageUrl = dataUrl;
        previewImage.src = dataUrl;
        resolve();
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  function sliceImageIntoPieces() {
    if (!state.image) return;
    const rows = state.gridRows;
    const cols = state.gridCols;
    const total = rows * cols;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // Draw into a square canvas based on the shortest side
    const minSide = Math.min(state.image.width, state.image.height);
    canvas.width = minSide;
    canvas.height = minSide;

    const offsetX = (state.image.width - minSide) / 2;
    const offsetY = (state.image.height - minSide) / 2;

    ctx.drawImage(
      state.image,
      offsetX,
      offsetY,
      minSide,
      minSide,
      0,
      0,
      minSide,
      minSide
    );

    const pieceSize = Math.floor(minSide / Math.max(rows, cols));

    state.pieces = [];
    let idCounter = 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = c * pieceSize;
        const sy = r * pieceSize;
        const sw = pieceSize;
        const sh = pieceSize;

        const pieceCanvas = document.createElement('canvas');
        const pctx = pieceCanvas.getContext('2d');
        pieceCanvas.width = sw;
        pieceCanvas.height = sh;
        pctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        const dataUrl = pieceCanvas.toDataURL('image/png');

        state.pieces.push({
          id: String(idCounter++),
          correctIndex: r * cols + c,
          currentIndex: null,
          imgDataUrl: dataUrl,
        });
      }
    }
  }

  function newGame() {
    if (!state.image) {
      // Create a friendly default if no image uploaded yet
      createDefaultImage().then(() => startGameNow());
    } else {
      startGameNow();
    }
  }

  function startGameNow() {
    const pieceCount = Number(piecesSelect.value);
    const { rows, cols } = chooseGrid(pieceCount);
    state.gridRows = rows;
    state.gridCols = cols;
    state.pieceCount = rows * cols;

    resetGameStats();
    createBoardGrid(rows, cols);
    sliceImageIntoPieces();
    shufflePieces();
    startTimer();
    state.isPlaying = true;
  }

  function createDefaultImage() {
    // Create a cute default image with emojis/text
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const size = 800;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      const gradient = ctx.createLinearGradient(0, 0, size, size);
      gradient.addColorStop(0, '#3b82f6');
      gradient.addColorStop(1, '#22c55e');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);

      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = 'bold 120px Poppins, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🦄✨', size / 2, size / 2 - 120);
      ctx.fillText('Have Fun!', size / 2, size / 2 + 40);

      const dataUrl = canvas.toDataURL('image/png');
      setImageFromDataUrl(dataUrl).then(resolve);
    });
  }

  // Event wiring
  imageInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await setImageFromFile(file);
    if (state.isPlaying) {
      newGame();
    }
  });

  piecesSelect.addEventListener('change', () => {
    if (!state.image) return;
    newGame();
  });

  newGameBtn.addEventListener('click', () => {
    newGame();
  });

  shuffleBtn.addEventListener('click', () => {
    if (!state.image) return;
    shufflePieces();
    resetGameStats();
    startTimer();
  });

  previewBtn.addEventListener('click', () => openPreview());
  closePreviewBtn.addEventListener('click', () => closePreview());

  musicBtn.addEventListener('click', () => {
    state.audioOn = !state.audioOn;
    setMusicButton();
    if (state.audioOn) tryPlayAudio(); else stopAudio();
  });

  playAgainBtn.addEventListener('click', () => {
    winOverlay.hidden = true;
    newGame();
  });

  keepPlayingBtn.addEventListener('click', () => {
    winOverlay.hidden = true;
  });

  // Initialize
  setupAudio();
  setMusicButton();
  createDefaultImage().then(() => newGame());

  // Register service worker for offline/PWA (requires HTTPS when accessed remotely)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    });
  }
})(); 