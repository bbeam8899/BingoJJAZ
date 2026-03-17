const BOARD_SIZE = 5;
const CENTER_INDEX = 12;
const CENTER_TEXT = "JJAZ";
const DISCORD_URL = "https://discord.gg/jFmW4hjY";
const SESSION_STORAGE_KEY = "bingo-session-state";
const REWARD_IMAGE_PATH = "assets/bingo-reward.png";
const REWARD_IMAGE_FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 520'%3E%3Cdefs%3E%3ClinearGradient id='bg' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%23311b52'/%3E%3Cstop offset='55%25' stop-color='%238b5cf6'/%3E%3Cstop offset='100%25' stop-color='%23f59e0b'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='800' height='520' rx='40' fill='url(%23bg)'/%3E%3Ccircle cx='620' cy='120' r='80' fill='rgba(255,255,255,0.18)'/%3E%3Ccircle cx='180' cy='150' r='120' fill='rgba(255,255,255,0.08)'/%3E%3Crect x='64' y='330' width='672' height='120' rx='28' fill='rgba(15,10,25,0.24)' stroke='rgba(255,255,255,0.28)'/%3E%3Ctext x='400' y='204' font-family='Arial' font-size='68' font-weight='800' text-anchor='middle' fill='white'%3EBINGO!%3C/text%3E%3Ctext x='400' y='384' font-family='Arial' font-size='34' font-weight='700' text-anchor='middle' fill='white'%3EReward image placeholder%3C/text%3E%3Ctext x='400' y='426' font-family='Arial' font-size='22' text-anchor='middle' fill='rgba(255,255,255,0.85)'%3EAdd assets/bingo-reward.png to replace this preview%3C/text%3E%3C/svg%3E";

const state = {
  mode: "player",
  room: null,
  adminKey: "",
  isAdminAuthenticated: false,
  hasJoinedRoom: false,
  playerBoard: [],
  matchedIndexes: new Set([CENTER_INDEX]),
  playerName: "",
  eventSource: null,
  connectionStatus: "offline",
  bingoShown: false
};

const adminModeBtn = document.getElementById("adminModeBtn");
const playerModeBtn = document.getElementById("playerModeBtn");
const adminSetup = document.getElementById("adminSetup");
const playerSetup = document.getElementById("playerSetup");
const adminNameInput = document.getElementById("adminNameInput");
const adminMapInput = document.getElementById("adminMapInput");
const adminRoomInput = document.getElementById("adminRoomInput");
const adminKeyInput = document.getElementById("adminKeyInput");
const playerNameInput = document.getElementById("playerNameInput");
const playerRoomInput = document.getElementById("playerRoomInput");
const createRoomBtn = document.getElementById("createRoomBtn");
const unlockAdminBtn = document.getElementById("unlockAdminBtn");
const randomCallBtn = document.getElementById("randomCallBtn");
const resetCallsBtn = document.getElementById("resetCallsBtn");
const joinRoomBtn = document.getElementById("joinRoomBtn");
const shuffleBoardBtn = document.getElementById("shuffleBoardBtn");
const roomCodeLabel = document.getElementById("roomCodeLabel");
const modeLabel = document.getElementById("modeLabel");
const mapLabel = document.getElementById("mapLabel");
const liveCountLabel = document.getElementById("liveCountLabel");
const displayName = document.getElementById("displayName");
const displayMap = document.getElementById("displayMap");
const boardStatusBadge = document.getElementById("boardStatusBadge");
const boardElement = document.getElementById("board");
const playerBoardView = document.getElementById("playerBoardView");
const adminCallView = document.getElementById("adminCallView");
const modeSwitch = document.querySelector(".mode-switch");
const statusStrip = document.querySelector(".status-strip");
const sidePanel = document.querySelector(".side-panel");
const callGrid = document.getElementById("callGrid");
const lastCallLabel = document.getElementById("lastCallLabel");
const calledTotalLabel = document.getElementById("calledTotalLabel");
const connectionLabel = document.getElementById("connectionLabel");
const connectionDot = document.getElementById("connectionDot");
const calledWordsElement = document.getElementById("calledWords");
const shareSection = document.getElementById("shareSection");
const shareLinkInput = document.getElementById("shareLinkInput");
const adminLinkInput = document.getElementById("adminLinkInput");
const copyShareBtn = document.getElementById("copyShareBtn");
const copyAdminLinkBtn = document.getElementById("copyAdminLinkBtn");
const hintText = document.getElementById("hintText");
const adminHelperText = document.getElementById("adminHelperText");
const modal = document.getElementById("bingoModal");
const bingoMessage = document.getElementById("bingoMessage");
const closeModalBtn = document.getElementById("closeModal");
const rewardImage = document.getElementById("rewardImage");
const discordLink = document.getElementById("discordLink");

function sanitizeLabel(value, fallback) {
  const trimmed = value.trim();
  return trimmed ? trimmed.toUpperCase() : fallback;
}

function normalizeRoomCode(value) {
  return String(value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
}

function shuffle(array) {
  const copy = [...array];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
  }

  return copy;
}

function createBoardWords(wordPool) {
  const randomWords = shuffle(wordPool).slice(0, 24);
  const board = [];
  let wordIndex = 0;

  for (let index = 0; index < BOARD_SIZE * BOARD_SIZE; index += 1) {
    if (index === CENTER_INDEX) {
      board.push(CENTER_TEXT);
    } else {
      board.push(randomWords[wordIndex]);
      wordIndex += 1;
    }
  }

  return board;
}

function getWinningLines() {
  const lines = [];

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const rowLine = [];
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      rowLine.push(row * BOARD_SIZE + col);
    }
    lines.push(rowLine);
  }

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    const columnLine = [];
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      columnLine.push(row * BOARD_SIZE + col);
    }
    lines.push(columnLine);
  }

  const diagonalOne = [];
  const diagonalTwo = [];

  for (let index = 0; index < BOARD_SIZE; index += 1) {
    diagonalOne.push(index * BOARD_SIZE + index);
    diagonalTwo.push(index * BOARD_SIZE + (BOARD_SIZE - index - 1));
  }

  lines.push(diagonalOne, diagonalTwo);
  return lines;
}

function hasBingo() {
  return getWinningLines().some((line) => line.every((index) => state.matchedIndexes.has(index)));
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

function getHashAdminKey() {
  const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
  const params = new URLSearchParams(hash);
  return params.get("admin") || "";
}

function setHashAdminKey(adminKey) {
  const params = new URLSearchParams(window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "");

  if (adminKey) {
    params.set("admin", adminKey);
  } else {
    params.delete("admin");
  }

  const nextHash = params.toString();
  const nextUrl = `${window.location.pathname}${window.location.search}${nextHash ? `#${nextHash}` : ""}`;
  window.history.replaceState({}, "", nextUrl);
}

function persistSessionState() {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
      mode: state.mode,
      roomCode: state.room?.code || "",
      adminKey: state.adminKey || "",
      isAdminAuthenticated: state.isAdminAuthenticated,
      hasJoinedRoom: state.hasJoinedRoom,
      playerBoard: state.playerBoard,
      playerName: playerNameInput.value,
      adminName: adminNameInput.value,
      adminMap: adminMapInput.value,
      adminRoomCode: adminRoomInput.value,
      adminKeyInput: adminKeyInput.value,
      playerRoomCode: playerRoomInput.value,
      bingoShown: state.bingoShown
    }));
  } catch (error) {
  }
}

function readSessionState() {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function saveAdminKey(roomCode, adminKey) {
  persistSessionState();
}

function loadAdminKey(roomCode) {
  const sessionState = readSessionState();
  return sessionState?.adminKey || "";
}

function clearAdminKey(roomCode) {
  persistSessionState();
}

function isAdminReady() {
  return Boolean(state.room && state.adminKey && state.isAdminAuthenticated);
}

function setMode(mode) {
  state.mode = mode;

  adminModeBtn.classList.toggle("active", mode === "admin");
  playerModeBtn.classList.toggle("active", mode === "player");
  adminModeBtn.classList.toggle("hidden", mode === "player" && Boolean(state.room) && !state.isAdminAuthenticated);
  playerModeBtn.classList.toggle("hidden", mode === "admin");
  modeSwitch.classList.toggle("hidden", mode === "player" && Boolean(state.room) && !state.isAdminAuthenticated);
  adminSetup.classList.toggle("hidden", mode !== "admin");
  playerSetup.classList.toggle("hidden", mode !== "player");
  playerBoardView.classList.toggle("hidden", mode !== "player");
  adminCallView.classList.toggle("hidden", !(mode === "admin" && state.isAdminAuthenticated));
  shareSection.classList.toggle("hidden", !(mode === "admin" && state.isAdminAuthenticated));
  sidePanel.classList.toggle("hidden", mode !== "admin");
  statusStrip.classList.toggle("hidden", mode !== "admin");
  modeLabel.textContent = mode.toUpperCase();
  hintText.textContent = mode === "admin"
    ? state.isAdminAuthenticated
      ? "Admin controls are unlocked. Only this private admin session can call words for the room."
      : "Admin controls are locked. Enter the private admin key to manage an existing room, or create a new room."
    : "Join a room to receive your own card. Matching words are highlighted automatically when the admin calls them.";

  syncStatusLabels();
  updatePublicView();
  updateControls();
  updateUrl();
  persistSessionState();
}

function syncStatusLabels() {
  const room = state.room;
  const mapName = room?.mapName || "UNKNOWN MAP";
  const roomCode = room?.code || "-";
  const currentName = state.mode === "admin" ? adminNameInput.value : playerNameInput.value;

  displayName.textContent = sanitizeLabel(currentName, state.mode === "admin" ? "ADMIN" : "PLAYER");
  displayMap.textContent = sanitizeLabel(mapName, "UNKNOWN MAP");
  mapLabel.textContent = sanitizeLabel(mapName, "UNKNOWN MAP");
  roomCodeLabel.textContent = roomCode;
  liveCountLabel.textContent = String(room?.onlineCount || 0);
  lastCallLabel.textContent = room?.lastCalledWord || "-";
  calledTotalLabel.textContent = String(room?.calledWords?.length || 0);

  if (!room) {
    boardStatusBadge.textContent = "Waiting for room";
  } else if (state.mode === "admin") {
    boardStatusBadge.textContent = state.isAdminAuthenticated ? "Admin unlocked" : "Admin locked";
  } else {
    boardStatusBadge.textContent = "Live room connected";
  }

  adminHelperText.textContent = state.isAdminAuthenticated
    ? "This room is unlocked for the real admin only. Keep the admin key and private admin link secret."
    : "Only the real admin can unlock room controls with the private admin key. Players should only use the player link.";
}

function renderCalledWords() {
  const calledWords = state.room?.calledWords || [];
  calledWordsElement.innerHTML = "";

  if (!calledWords.length) {
    const empty = document.createElement("span");
    empty.className = "empty-state";
    empty.textContent = "No called words yet";
    calledWordsElement.appendChild(empty);
    return;
  }

  calledWords.forEach((word) => {
    const pill = document.createElement("span");
    pill.className = "called-pill";
    pill.textContent = word;
    calledWordsElement.appendChild(pill);
  });
}

function renderBoard() {
  boardElement.innerHTML = "";

  if (!state.playerBoard.length) {
    const emptyCard = document.createElement("div");
    emptyCard.className = "cell";
    emptyCard.textContent = state.mode === "player" ? "JOIN ROOM" : "LOCKED";
    boardElement.appendChild(emptyCard);
    return;
  }

  state.playerBoard.forEach((word, index) => {
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.textContent = word;

    if (index === CENTER_INDEX) {
      cell.classList.add("center", "selected");
    } else if (state.matchedIndexes.has(index)) {
      cell.classList.add("selected");
    }

    boardElement.appendChild(cell);
  });
}

function renderCallGrid() {
  callGrid.innerHTML = "";

  if (!state.isAdminAuthenticated) {
    const empty = document.createElement("span");
    empty.className = "empty-state";
    empty.textContent = "Unlock admin with the private admin key";
    callGrid.appendChild(empty);
    return;
  }

  const wordPool = state.room?.wordPool || [];
  const calledWords = new Set(state.room?.calledWords || []);

  if (!wordPool.length) {
    const empty = document.createElement("span");
    empty.className = "empty-state";
    empty.textContent = "Create room first";
    callGrid.appendChild(empty);
    return;
  }

  wordPool.forEach((word) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "call-chip";
    button.textContent = word;
    button.classList.toggle("called", calledWords.has(word));
    button.disabled = calledWords.has(word);
    button.addEventListener("click", () => callWord(word));
    callGrid.appendChild(button);
  });
}

function updatePublicView() {
  if (state.mode === "player") {
    boardStatusBadge.textContent = state.room ? "Random Bingo Board" : "Join room to generate board";
    joinRoomBtn.textContent = state.hasJoinedRoom && state.room ? "Joined" : "Join Room";
  }
}

function computeMatchedIndexes() {
  const calledWords = new Set(state.room?.calledWords || []);
  const matched = new Set([CENTER_INDEX]);

  state.playerBoard.forEach((word, index) => {
    if (index !== CENTER_INDEX && calledWords.has(word)) {
      matched.add(index);
    }
  });

  state.matchedIndexes = matched;
}

function showBingoModal() {
  const winnerName = sanitizeLabel(state.playerName || playerNameInput.value, "PLAYER");
  bingoMessage.textContent = `ยินดีด้วย ${winnerName} คุณได้ BINGO แล้ว เชิญรับของขวัญที่ Discord`;
  discordLink.href = DISCORD_URL;
  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
}

function hideBingoModal() {
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
}

function updateConnection(status) {
  state.connectionStatus = status;
  const online = status === "online";
  connectionLabel.textContent = online ? "Realtime Connected" : "Offline";
  connectionDot.classList.toggle("online", online);
  connectionDot.classList.toggle("offline", !online);
}

function updateControls() {
  const roomReady = Boolean(state.room);
  const adminReady = isAdminReady();

  randomCallBtn.disabled = !adminReady;
  resetCallsBtn.disabled = !adminReady;
  shuffleBoardBtn.disabled = !roomReady || state.mode !== "player";
}

function updateShareLink() {
  if (!state.room) {
    shareLinkInput.value = "";
    adminLinkInput.value = "";
    return;
  }

  const playerUrl = new URL(window.location.href);
  playerUrl.searchParams.set("mode", "player");
  playerUrl.searchParams.set("room", state.room.code);
  playerUrl.hash = "";
  shareLinkInput.value = playerUrl.toString();

  if (state.isAdminAuthenticated && state.adminKey) {
    const adminUrl = new URL(window.location.href);
    adminUrl.searchParams.set("mode", "admin");
    adminUrl.searchParams.set("room", state.room.code);
    adminUrl.hash = `admin=${encodeURIComponent(state.adminKey)}`;
    adminLinkInput.value = adminUrl.toString();
  } else {
    adminLinkInput.value = "";
  }
}

function updateUrl() {
  const url = new URL(window.location.href);
  url.searchParams.set("mode", state.mode);

  if (state.room?.code) {
    url.searchParams.set("room", state.room.code);
  } else {
    url.searchParams.delete("room");
  }

  window.history.replaceState({}, "", `${url.pathname}${url.search}${window.location.hash}`);
}

function closeStream() {
  if (state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }
}

function openStream(roomCode) {
  closeStream();

  const stream = new EventSource(`/events?room=${encodeURIComponent(roomCode)}`);
  state.eventSource = stream;

  stream.onopen = () => {
    updateConnection("online");
  };

  stream.onerror = () => {
    updateConnection("offline");
  };

  stream.addEventListener("room_state", (event) => {
    const payload = JSON.parse(event.data);
    applyRoomState(payload.room);
  });
}

function applyRoomState(room) {
  state.room = room;

  if (state.mode === "player" && !state.playerBoard.length && room.wordPool?.length) {
    state.playerBoard = createBoardWords(room.wordPool);
  }

  computeMatchedIndexes();
  syncStatusLabels();
  renderBoard();
  renderCallGrid();
  renderCalledWords();
  updatePublicView();
  updateShareLink();
  updateControls();
  updateUrl();
  checkBingoState();
  persistSessionState();
}

function checkBingoState() {
  if (state.mode !== "player" || !state.playerBoard.length) {
    state.bingoShown = false;
    return;
  }

  const bingo = hasBingo();

  if (bingo && !state.bingoShown) {
    state.bingoShown = true;
    showBingoModal();
  }

  if (!bingo) {
    state.bingoShown = false;
  }
}

function lockAdminAccess(resetKeyInput = false) {
  state.isAdminAuthenticated = false;
  state.adminKey = "";

  if (resetKeyInput) {
    adminKeyInput.value = "";
  }

  setHashAdminKey("");
  renderCallGrid();
  updateShareLink();
  updateControls();
  syncStatusLabels();
  persistSessionState();
}

async function authenticateAdmin(roomCode, adminKey, options = {}) {
  const normalizedRoomCode = normalizeRoomCode(roomCode);
  const trimmedKey = String(adminKey || "").trim();

  if (!normalizedRoomCode || !trimmedKey) {
    throw new Error("Room code and admin key are required");
  }

  const data = await api(`/api/rooms/${normalizedRoomCode}/auth`, {
    method: "POST",
    body: JSON.stringify({
      adminKey: trimmedKey
    })
  });

  state.adminKey = trimmedKey;
  state.isAdminAuthenticated = true;
  adminKeyInput.value = trimmedKey;
  saveAdminKey(normalizedRoomCode, trimmedKey);

  if (options.persistHash !== false) {
    setHashAdminKey(trimmedKey);
  }

  applyRoomState(data.room);
  return data;
}

async function unlockAdmin() {
  const roomCode = normalizeRoomCode(adminRoomInput.value || state.room?.code || "");
  const adminKey = adminKeyInput.value.trim();

  if (!roomCode || !adminKey) {
    alert("Please enter both room code and admin key");
    return;
  }

  try {
    const roomData = state.room?.code === roomCode ? { room: state.room } : await api(`/api/rooms/${roomCode}`);
    adminNameInput.value = roomData.room.adminName || "";
    adminMapInput.value = roomData.room.mapName || "";
    adminRoomInput.value = roomCode;
    playerRoomInput.value = roomCode;
    await authenticateAdmin(roomCode, adminKey);
    setMode("admin");

    if (!state.eventSource || state.room?.code !== roomCode) {
      openStream(roomCode);
    }

    updateConnection("online");
  } catch (error) {
    lockAdminAccess();
    alert(error.message);
  }
}

async function createRoom() {
  try {
    const payload = {
      adminName: adminNameInput.value.trim(),
      mapName: adminMapInput.value.trim(),
      roomCode: normalizeRoomCode(adminRoomInput.value)
    };
    const data = await api("/api/rooms", {
      method: "POST",
      body: JSON.stringify(payload)
    });

    state.adminKey = data.adminKey;
    state.isAdminAuthenticated = true;
    state.hasJoinedRoom = false;
    adminRoomInput.value = data.room.code;
    adminKeyInput.value = data.adminKey;
    playerRoomInput.value = data.room.code;
    saveAdminKey(data.room.code, data.adminKey);
    setHashAdminKey(data.adminKey);

    applyRoomState(data.room);
    setMode("admin");
    openStream(data.room.code);
    updateConnection("online");
  } catch (error) {
    alert(error.message);
  }
}

async function joinRoom() {
  const roomCode = normalizeRoomCode(playerRoomInput.value);

  if (!roomCode) {
    alert("Please enter a room code");
    return;
  }

  try {
    state.playerName = playerNameInput.value.trim();
    const data = await api(`/api/rooms/${roomCode}`);
    state.playerBoard = createBoardWords(data.room.wordPool);
    state.bingoShown = false;
    state.hasJoinedRoom = true;
    hideBingoModal();

    if (state.room?.code && state.room.code !== roomCode) {
      clearAdminKey(state.room.code);
      setHashAdminKey("");
    }

    state.isAdminAuthenticated = false;
    state.adminKey = "";
    adminKeyInput.value = "";
    applyRoomState(data.room);
    setMode("player");
    openStream(roomCode);
    updateConnection("online");
  } catch (error) {
    alert(error.message);
  }
}

async function callWord(word) {
  if (!isAdminReady()) {
    return;
  }

  try {
    const data = await api(`/api/rooms/${state.room.code}/call`, {
      method: "POST",
      body: JSON.stringify({
        adminKey: state.adminKey,
        word
      })
    });
    applyRoomState(data.room);
  } catch (error) {
    if (error.message.toLowerCase().includes("admin")) {
      lockAdminAccess();
    }
    alert(error.message);
  }
}

async function callRandomWord() {
  if (!isAdminReady()) {
    return;
  }

  try {
    const data = await api(`/api/rooms/${state.room.code}/call-random`, {
      method: "POST",
      body: JSON.stringify({
        adminKey: state.adminKey
      })
    });
    applyRoomState(data.room);
  } catch (error) {
    if (error.message.toLowerCase().includes("admin")) {
      lockAdminAccess();
    }
    alert(error.message);
  }
}

async function resetCalls() {
  if (!isAdminReady()) {
    return;
  }

  try {
    const data = await api(`/api/rooms/${state.room.code}/reset`, {
      method: "POST",
      body: JSON.stringify({
        adminKey: state.adminKey
      })
    });
    state.bingoShown = false;
    hideBingoModal();
    applyRoomState(data.room);
  } catch (error) {
    if (error.message.toLowerCase().includes("admin")) {
      lockAdminAccess();
    }
    alert(error.message);
  }
}

function shufflePlayerBoard() {
  if (!state.room?.wordPool?.length) {
    return;
  }

  state.playerBoard = createBoardWords(state.room.wordPool);
  state.bingoShown = false;
  hideBingoModal();
  computeMatchedIndexes();
  renderBoard();
  checkBingoState();
  persistSessionState();
}

async function bootstrapFromUrl() {
  const sessionState = readSessionState();
  const url = new URL(window.location.href);
  const requestedMode = url.searchParams.get("mode") || sessionState?.mode;
  const roomCode = normalizeRoomCode(url.searchParams.get("room") || sessionState?.roomCode || "");
  const hashAdminKey = getHashAdminKey();

  if (sessionState) {
    playerNameInput.value = sessionState.playerName || "";
    adminNameInput.value = sessionState.adminName || "";
    adminMapInput.value = sessionState.adminMap || "";
    adminRoomInput.value = sessionState.adminRoomCode || "";
    adminKeyInput.value = sessionState.adminKeyInput || "";
    playerRoomInput.value = sessionState.playerRoomCode || "";
    state.playerName = sessionState.playerName || "";
    state.hasJoinedRoom = Boolean(sessionState.hasJoinedRoom);
    state.playerBoard = Array.isArray(sessionState.playerBoard) ? sessionState.playerBoard : [];
    state.bingoShown = Boolean(sessionState.bingoShown);
  }

  if (requestedMode === "admin" || requestedMode === "player") {
    state.mode = requestedMode;
  } else {
    state.mode = "player";
  }

  if (!roomCode) {
    lockAdminAccess(true);
    state.hasJoinedRoom = false;
    setMode(state.mode === "admin" ? "player" : state.mode);
    updateConnection("offline");
    renderBoard();
    renderCallGrid();
    renderCalledWords();
    updateControls();
    return;
  }

  try {
    const data = await api(`/api/rooms/${roomCode}`);
    state.room = data.room;
    adminRoomInput.value = roomCode;
    playerRoomInput.value = roomCode;
    adminNameInput.value = data.room.adminName || "";
    adminMapInput.value = data.room.mapName || "";

    if (state.mode === "admin") {
      const rememberedKey = hashAdminKey || loadAdminKey(roomCode);

      if (rememberedKey) {
        try {
          await authenticateAdmin(roomCode, rememberedKey, { persistHash: Boolean(hashAdminKey) });
        } catch (error) {
          lockAdminAccess(true);
          state.mode = "player";
          state.hasJoinedRoom = true;
          if (!state.playerBoard.length) {
            state.playerBoard = createBoardWords(data.room.wordPool);
          }
          applyRoomState(data.room);
          alert("Admin access denied. Opening in player mode instead.");
        }
      } else {
        lockAdminAccess(true);
        state.mode = "player";
        state.hasJoinedRoom = true;
        if (!state.playerBoard.length) {
          state.playerBoard = createBoardWords(data.room.wordPool);
        }
        applyRoomState(data.room);
      }
    } else {
      lockAdminAccess(true);
      state.hasJoinedRoom = true;
      if (!state.playerBoard.length) {
        state.playerBoard = createBoardWords(data.room.wordPool);
      }
      applyRoomState(data.room);
    }

    setMode(state.mode);
    openStream(roomCode);
  } catch (error) {
    updateConnection("offline");
    renderBoard();
    renderCallGrid();
    renderCalledWords();
    updateControls();
  }
}

function configureRewardImage() {
  rewardImage.src = REWARD_IMAGE_PATH;
  rewardImage.addEventListener("error", () => {
    rewardImage.src = REWARD_IMAGE_FALLBACK;
  }, { once: true });
}

async function copyText(value, button) {
  if (!value) {
    return;
  }

  try {
    await navigator.clipboard.writeText(value);
    const originalText = button.textContent;
    button.textContent = "Copied";
    window.setTimeout(() => {
      button.textContent = originalText;
    }, 1200);
  } catch (error) {
    alert("Copy failed");
  }
}

adminModeBtn.addEventListener("click", async () => {
  if (state.room?.code && !state.isAdminAuthenticated) {
    adminRoomInput.value = state.room.code;
  }

  setMode("admin");
  renderCallGrid();
});

playerModeBtn.addEventListener("click", () => {
  setMode("player");
});

adminNameInput.addEventListener("input", () => {
  syncStatusLabels();
  persistSessionState();
});
adminMapInput.addEventListener("input", () => {
  syncStatusLabels();
  persistSessionState();
});
adminRoomInput.addEventListener("input", () => {
  adminRoomInput.value = normalizeRoomCode(adminRoomInput.value);
  persistSessionState();
});
playerRoomInput.addEventListener("input", () => {
  playerRoomInput.value = normalizeRoomCode(playerRoomInput.value);
  persistSessionState();
});
adminKeyInput.addEventListener("input", persistSessionState);
playerNameInput.addEventListener("input", () => {
  state.playerName = playerNameInput.value.trim();
  syncStatusLabels();
  persistSessionState();
});

createRoomBtn.addEventListener("click", createRoom);
unlockAdminBtn.addEventListener("click", unlockAdmin);
joinRoomBtn.addEventListener("click", joinRoom);
randomCallBtn.addEventListener("click", callRandomWord);
resetCallsBtn.addEventListener("click", resetCalls);
shuffleBoardBtn.addEventListener("click", shufflePlayerBoard);

copyShareBtn.addEventListener("click", () => {
  copyText(shareLinkInput.value, copyShareBtn);
});

copyAdminLinkBtn.addEventListener("click", () => {
  copyText(adminLinkInput.value, copyAdminLinkBtn);
});

closeModalBtn.addEventListener("click", hideBingoModal);
modal.addEventListener("click", (event) => {
  if (event.target === modal) {
    hideBingoModal();
  }
});

window.addEventListener("beforeunload", (event) => {
  closeStream();
  persistSessionState();
  const warningMessage = "อย่าพึ่งปิดไม่งั้นทุกอย่างจะ Reset !!!";
  event.preventDefault();
  event.returnValue = warningMessage;
  return warningMessage;
});

configureRewardImage();
discordLink.href = DISCORD_URL;
bootstrapFromUrl();
