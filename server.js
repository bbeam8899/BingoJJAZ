const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";
const ROOT_DIR = __dirname;
const ROOM_TTL_MS = 12 * 60 * 60 * 1000;

const DEFAULT_WORD_POOL = [
  "LINE UP KILLED",
  "ACE",
  "TEAM ACE",
  "THRIFTY",
  "OVERTIME",
  "FLAWLESS",
  "CLUTCH 1V3",
  "CLUTCH 1V4",
  "CLUTCH 1V5",
  "OP NO SCOPE",
  "DEFUSE < 1 SEC",
  "THROUGH SMOKE",
  "BLINDED KILLED",
  "SHORTY KILLED",
  "KNIFE KILL",
  "MOLLY KILLED",
  "BATTLEPASS SKIN",
  "TECH PAUSE",
  "USELESS TIMEOUT",
  "ECO WIN",
  "FORCE BUY WIN",
  "WALLBANG",
  "COLLATERAL KILL",
  "SPIKE STICK",
  "FAKE DEFUSE",
  "JUMP SHOT",
  "SHERIFF ONE TAP",
  "TEAM FLASH",
  "RAGE SPRAY",
  "WHIFFED EASY KILL",
  "TRIPLE SPRAYDOWN",
  "QUADRA KILL",
  "NO ARMOR WIN",
  "LOW HP CLUTCH",
  "AFK ROUND",
  "RUSH A",
  "RUSH B",
  "SAVE ROUND",
  "RETAKE WIN",
  "POST PLANT LINEUP",
  "FIRST BLOOD",
  "LAST SECOND PLANT",
  "SNEAKY BACKSTAB",
  "TEAMMATE BAIT",
  "TILT MOMENT",
  "NINJA DEFUSE",
  "SMOKE KILL",
  "ULT ORB FIGHT",
  "7-0 START",
  "COMEBACK WIN",
  "30 KILLS",
  "PERFECT PISTOL",
  "NT BRO",
  "BUNNY HOP PEAK",
  "RUN AND GUN"
];

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp"
};

const rooms = new Map();

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function sanitizeRoomCode(value = "") {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
}

function uniqueRoomCode() {
  let code = "";

  do {
    code = crypto.randomBytes(3).toString("hex").toUpperCase();
  } while (rooms.has(code));

  return code;
}

function parseBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let length = 0;

    request.on("data", (chunk) => {
      chunks.push(chunk);
      length += chunk.length;

      if (length > 1024 * 1024) {
        reject(new Error("Payload too large"));
        request.destroy();
      }
    });

    request.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(new Error("Invalid JSON body"));
      }
    });

    request.on("error", reject);
  });
}

function setCors(response) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function roomState(room) {
  return {
    code: room.code,
    adminName: room.adminName,
    mapName: room.mapName,
    wordPool: room.wordPool,
    calledWords: room.calledWords,
    lastCalledWord: room.lastCalledWord,
    updatedAt: room.updatedAt,
    onlineCount: room.connections.size
  };
}

function broadcastRoom(room) {
  const message = `event: room_state\ndata: ${JSON.stringify({ room: roomState(room) })}\n\n`;

  for (const connection of room.connections) {
    connection.write(message);
  }
}

function createRoom(payload) {
  const code = payload.roomCode || uniqueRoomCode();
  const room = {
    code,
    adminKey: crypto.randomBytes(16).toString("hex"),
    adminName: (payload.adminName || "ADMIN").trim() || "ADMIN",
    mapName: (payload.mapName || "UNKNOWN MAP").trim() || "UNKNOWN MAP",
    wordPool: [...DEFAULT_WORD_POOL],
    calledWords: [],
    lastCalledWord: "",
    updatedAt: Date.now(),
    connections: new Set()
  };

  rooms.set(code, room);
  return room;
}

function requireAdmin(room, adminKey) {
  return Boolean(adminKey) && adminKey === room.adminKey;
}

function serveStaticFile(requestPath, response) {
  const resolvedPath = requestPath === "/" ? "/index.html" : requestPath;
  const safePath = path.normalize(resolvedPath).replace(/^(\.\.[\\/])+/, "");
  const absolutePath = path.join(ROOT_DIR, safePath);

  if (!absolutePath.startsWith(ROOT_DIR)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  fs.readFile(absolutePath, (error, content) => {
    if (error) {
      if (error.code === "ENOENT") {
        sendJson(response, 404, { error: "Not found" });
        return;
      }

      sendJson(response, 500, { error: "Unable to read file" });
      return;
    }

    response.writeHead(200, {
      "Content-Type": CONTENT_TYPES[path.extname(absolutePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": absolutePath.endsWith(".html") ? "no-store" : "public, max-age=3600"
    });
    response.end(content);
  });
}

function cleanupRooms() {
  const now = Date.now();

  for (const [code, room] of rooms.entries()) {
    if (!room.connections.size && now - room.updatedAt > ROOM_TTL_MS) {
      rooms.delete(code);
    }
  }
}

const server = http.createServer(async (request, response) => {
  setCors(response);

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host}`);
  const pathname = url.pathname;

  try {
    if (request.method === "GET" && pathname === "/events") {
      const roomCode = sanitizeRoomCode(url.searchParams.get("room") || "");
      const room = rooms.get(roomCode);

      if (!room) {
        sendJson(response, 404, { error: "Room not found" });
        return;
      }

      response.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive"
      });

      room.connections.add(response);
      room.updatedAt = Date.now();
      response.write(`event: room_state\ndata: ${JSON.stringify({ room: roomState(room) })}\n\n`);
      broadcastRoom(room);

      const keepAlive = setInterval(() => {
        response.write(`event: ping\ndata: ${Date.now()}\n\n`);
      }, 25000);

      request.on("close", () => {
        clearInterval(keepAlive);
        room.connections.delete(response);
        room.updatedAt = Date.now();
        broadcastRoom(room);
      });

      return;
    }

    if (request.method === "POST" && pathname === "/api/rooms") {
      const body = await parseBody(request);
      const requestedCode = sanitizeRoomCode(body.roomCode || "");

      if (requestedCode && rooms.has(requestedCode)) {
        sendJson(response, 409, { error: "Room code already exists" });
        return;
      }

      const room = createRoom({
        adminName: body.adminName,
        mapName: body.mapName,
        roomCode: requestedCode
      });

      sendJson(response, 201, {
        room: roomState(room),
        adminKey: room.adminKey
      });
      return;
    }

    if (request.method === "GET" && /^\/api\/rooms\/[^/]+$/.test(pathname)) {
      const roomCode = sanitizeRoomCode(pathname.split("/")[3] || "");
      const room = rooms.get(roomCode);

      if (!room) {
        sendJson(response, 404, { error: "Room not found" });
        return;
      }

      sendJson(response, 200, { room: roomState(room) });
      return;
    }

    if (request.method === "POST" && /^\/api\/rooms\/[^/]+\/auth$/.test(pathname)) {
      const roomCode = sanitizeRoomCode(pathname.split("/")[3] || "");
      const room = rooms.get(roomCode);

      if (!room) {
        sendJson(response, 404, { error: "Room not found" });
        return;
      }

      const body = await parseBody(request);

      if (!requireAdmin(room, body.adminKey)) {
        sendJson(response, 403, { error: "Invalid admin key" });
        return;
      }

      room.updatedAt = Date.now();
      sendJson(response, 200, { room: roomState(room), authenticated: true });
      return;
    }

    if (request.method === "POST" && /^\/api\/rooms\/[^/]+\/call$/.test(pathname)) {
      const roomCode = sanitizeRoomCode(pathname.split("/")[3] || "");
      const room = rooms.get(roomCode);

      if (!room) {
        sendJson(response, 404, { error: "Room not found" });
        return;
      }

      const body = await parseBody(request);

      if (!requireAdmin(room, body.adminKey)) {
        sendJson(response, 403, { error: "Invalid admin key" });
        return;
      }

      const word = String(body.word || "").trim().toUpperCase();

      if (!word || !room.wordPool.includes(word)) {
        sendJson(response, 400, { error: "Word is not in this room" });
        return;
      }

      if (!room.calledWords.includes(word)) {
        room.calledWords.push(word);
        room.lastCalledWord = word;
        room.updatedAt = Date.now();
      }

      broadcastRoom(room);
      sendJson(response, 200, { room: roomState(room) });
      return;
    }

    if (request.method === "POST" && /^\/api\/rooms\/[^/]+\/call-random$/.test(pathname)) {
      const roomCode = sanitizeRoomCode(pathname.split("/")[3] || "");
      const room = rooms.get(roomCode);

      if (!room) {
        sendJson(response, 404, { error: "Room not found" });
        return;
      }

      const body = await parseBody(request);

      if (!requireAdmin(room, body.adminKey)) {
        sendJson(response, 403, { error: "Invalid admin key" });
        return;
      }

      const remaining = room.wordPool.filter((word) => !room.calledWords.includes(word));

      if (!remaining.length) {
        sendJson(response, 400, { error: "All words were already called" });
        return;
      }

      const randomWord = remaining[Math.floor(Math.random() * remaining.length)];
      room.calledWords.push(randomWord);
      room.lastCalledWord = randomWord;
      room.updatedAt = Date.now();

      broadcastRoom(room);
      sendJson(response, 200, { room: roomState(room) });
      return;
    }

    if (request.method === "POST" && /^\/api\/rooms\/[^/]+\/reset$/.test(pathname)) {
      const roomCode = sanitizeRoomCode(pathname.split("/")[3] || "");
      const room = rooms.get(roomCode);

      if (!room) {
        sendJson(response, 404, { error: "Room not found" });
        return;
      }

      const body = await parseBody(request);

      if (!requireAdmin(room, body.adminKey)) {
        sendJson(response, 403, { error: "Invalid admin key" });
        return;
      }

      room.calledWords = [];
      room.lastCalledWord = "";
      room.updatedAt = Date.now();

      broadcastRoom(room);
      sendJson(response, 200, { room: roomState(room) });
      return;
    }

    serveStaticFile(pathname, response);
  } catch (error) {
    sendJson(response, 500, { error: error.message || "Unexpected server error" });
  }
});

setInterval(cleanupRooms, 30 * 60 * 1000);

server.listen(PORT, HOST, () => {
  console.log(`Bingo multiplayer server running at http://localhost:${PORT}`);
});
