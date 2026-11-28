// Локальный LAN WebSocket relay без внешних зависимостей (RFC 6455).
// Хост подключается с ?role=host&room=CODE, клиенты — с ?role=client&room=CODE.
// Клиентский трафик прозрачен: relay только добавляет peerId для хоста.
import http from "node:http";
import crypto from "node:crypto";
import os from "node:os";

const PORT = Number(process.env.LAN_PORT || 8787);
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_PAYLOAD = 16 * 1024 * 1024;

/** @type {Map<string, {host: Client|null, clients: Map<string, Client>}>} */
const rooms = new Map();

class Client {
  constructor(socket, peerId, role, roomCode) {
    this.socket = socket;
    this.peerId = peerId;
    this.role = role;
    this.roomCode = roomCode;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.closed = false;
  }
}

function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), "utf8");
  const length = data.length;
  let header;
  if (length < 126) {
    header = Buffer.alloc(2);
    header[1] = length;
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  header[0] = 0x80 | opcode;
  return Buffer.concat([header, data]);
}

function sendFrame(client, opcode, payload) {
  if (client.closed || client.socket.destroyed) return;
  try {
    client.socket.write(encodeFrame(opcode, payload));
  } catch {
    client.closed = true;
  }
}

function sendText(client, text) {
  sendFrame(client, 0x1, Buffer.from(text, "utf8"));
}

function closeClient(client) {
  if (client.closed) return;
  sendFrame(client, 0x8, Buffer.alloc(0));
  client.closed = true;
  client.socket.end();
  handleLeave(client);
}

function ensureRoom(code) {
  let room = rooms.get(code);
  if (!room) {
    room = { host: null, clients: new Map() };
    rooms.set(code, room);
  }
  return room;
}

function handleJoin(client) {
  const room = ensureRoom(client.roomCode);
  if (client.role === "host") {
    room.host = client;
    for (const peerId of room.clients.keys()) {
      sendText(client, JSON.stringify({ relay: "peer-join", peerId }));
    }
  } else {
    room.clients.set(client.peerId, client);
    if (room.host) {
      sendText(room.host, JSON.stringify({ relay: "peer-join", peerId: client.peerId }));
    }
  }
}

function handleLeave(client) {
  const room = rooms.get(client.roomCode);
  if (!room) return;
  if (client.role === "host") {
    if (room.host === client) room.host = null;
  } else {
    room.clients.delete(client.peerId);
    if (room.host) {
      sendText(room.host, JSON.stringify({ relay: "peer-leave", peerId: client.peerId }));
    }
  }
  if (!room.host && room.clients.size === 0) rooms.delete(client.roomCode);
}

function handleHostCommand(host, text) {
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return;
  }
  if (!msg || typeof msg !== "object") return;
  const room = rooms.get(host.roomCode);
  if (!room) return;

  if (msg.relay === "send" && typeof msg.peerId === "string" && typeof msg.payload === "string") {
    const target = room.clients.get(msg.peerId);
    if (target) sendText(target, msg.payload);
  } else if (msg.relay === "broadcast" && typeof msg.payload === "string") {
    for (const target of room.clients.values()) sendText(target, msg.payload);
  } else if (msg.relay === "kick" && typeof msg.peerId === "string") {
    const target = room.clients.get(msg.peerId);
    if (target) closeClient(target);
  }
}

function handleText(client, text) {
  if (client.role === "host") handleHostCommand(client, text);
  else {
    const room = rooms.get(client.roomCode);
    if (room?.host) {
      sendText(room.host, JSON.stringify({ relay: "peer-msg", peerId: client.peerId, payload: text }));
    }
  }
}

function handleFrame(client, fin, opcode, payload) {
  if (opcode === 0x0) {
    client.fragments.push(payload);
    if (fin) {
      const text = Buffer.concat(client.fragments).toString("utf8");
      client.fragments = [];
      handleText(client, text);
    }
    return;
  }
  if (opcode === 0x1) {
    if (fin) handleText(client, payload.toString("utf8"));
    else client.fragments = [payload];
    return;
  }
  if (opcode === 0x8) {
    closeClient(client);
    return;
  }
  if (opcode === 0x9) {
    sendFrame(client, 0xa, payload);
  }
  // 0xA (pong) и неизвестные opcode игнорируются.
}

function processBuffer(client) {
  for (;;) {
    const buffer = client.buffer;
    if (buffer.length < 2) return;
    const first = buffer[0];
    const second = buffer[1];
    const fin = (first & 0x80) !== 0;
    const opcode = first & 0x0f;
    const masked = (second & 0x80) !== 0;
    let length = second & 0x7f;
    let offset = 2;

    if (length === 126) {
      if (buffer.length < offset + 2) return;
      length = buffer.readUInt16BE(offset);
      offset += 2;
    } else if (length === 127) {
      if (buffer.length < offset + 8) return;
      length = Number(buffer.readBigUInt64BE(offset));
      offset += 8;
    }
    if (length > MAX_PAYLOAD) {
      client.socket.destroy();
      return;
    }

    let mask = null;
    if (masked) {
      if (buffer.length < offset + 4) return;
      mask = buffer.subarray(offset, offset + 4);
      offset += 4;
    }
    if (buffer.length < offset + length) return;

    const payload = Buffer.from(buffer.subarray(offset, offset + length));
    if (mask) {
      for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];
    }
    client.buffer = buffer.subarray(offset + length);
    handleFrame(client, fin, opcode, payload);
    if (client.closed) return;
  }
}

function localAddresses() {
  const addresses = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.family === "IPv4" && !info.internal) addresses.push(info.address);
    }
  }
  return addresses;
}

const server = http.createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Munchkin Companion LAN relay. Подключайтесь по WebSocket.\n");
});

server.on("upgrade", (req, socket, head) => {
  const key = req.headers["sec-websocket-key"];
  if (!key || String(req.headers.upgrade ?? "").toLowerCase() !== "websocket") {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );

  let url;
  try {
    url = new URL(req.url ?? "/", "http://localhost");
  } catch {
    socket.destroy();
    return;
  }
  const role = url.searchParams.get("role") === "host" ? "host" : "client";
  const roomCode = (url.searchParams.get("room") || "DEFAULT").toUpperCase();
  const peerId = role === "host" ? "host" : crypto.randomUUID();
  const client = new Client(socket, peerId, role, roomCode);

  socket.on("data", (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    processBuffer(client);
  });
  socket.on("close", () => {
    if (client.closed) return;
    client.closed = true;
    handleLeave(client);
  });
  socket.on("error", () => {
    if (client.closed) return;
    client.closed = true;
    handleLeave(client);
  });

  handleJoin(client);
  if (head?.length) {
    client.buffer = Buffer.concat([client.buffer, head]);
    processBuffer(client);
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Munchkin LAN relay: 0.0.0.0:${PORT}`);
  for (const address of localAddresses()) console.log(`  ws://${address}:${PORT}`);
  console.log("Хост: ?role=host&room=CODE | Клиент: ?role=client&room=CODE");
});
