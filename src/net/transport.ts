// Абстракции транспорта LAN и детерминированная in-memory реализация для тестов.
// Никаких браузерных/Node API: реальный WebSocket-адаптер реализует те же интерфейсы.

type Listener<A extends unknown[]> = (...args: A) => void;

class Emitter<A extends unknown[]> {
  private readonly listeners = new Set<Listener<A>>();

  on(listener: Listener<A>): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(...args: A): void {
    for (const listener of [...this.listeners]) listener(...args);
  }
}

export interface LanClientTransport {
  readonly peerId?: string;
  connect(): void;
  send(raw: string): void;
  close(): void;
  onMessage(handler: (raw: string) => void): () => void;
  onOpen(handler: () => void): () => void;
  onClose(handler: () => void): () => void;
  onError(handler: (error: unknown) => void): () => void;
}

export interface LanHostTransport {
  start(): void;
  stop(): void;
  sendTo(peerId: string, raw: string): void;
  broadcast(raw: string): void;
  disconnect(peerId: string): void;
  onPeerConnect(handler: (peerId: string) => void): () => void;
  onPeerDisconnect(handler: (peerId: string) => void): () => void;
  onPeerMessage(handler: (peerId: string, raw: string) => void): () => void;
}

/**
 * Общая шина для тестов: хранит клиентские транспорты и передаёт строки
 * без сериализации в сеть. Разрыв связи моделируется закрытием клиента.
 */
export class MemoryLanHub {
  readonly hostTransport: LanHostTransport;
  private readonly memoryHost: MemoryHostTransport;
  private readonly clients = new Map<string, MemoryClientTransport>();
  private readonly connected = new Set<string>();
  private nextPeer = 1;

  constructor() {
    this.memoryHost = new MemoryHostTransport(this);
    this.hostTransport = this.memoryHost;
    this.hostTransport.start();
  }

  createClientTransport(peerId?: string): MemoryClientTransport {
    const id = peerId ?? `client-${this.nextPeer++}`;
    if (this.clients.has(id)) {
      throw new Error(`Транспорт ${id} уже создан`);
    }
    const client = new MemoryClientTransport(this, id);
    this.clients.set(id, client);
    return client;
  }

  /** Симуляция обрыва соединения со стороны клиента (без вызова close()). */
  dropPeer(peerId: string): void {
    this.clients.get(peerId)?.close();
  }

  getPeerIds(): string[] {
    return [...this.connected];
  }

  attach(client: MemoryClientTransport): void {
    this.connected.add(client.peerId);
    this.memoryHost.emitPeerConnect(client.peerId);
  }

  detach(client: MemoryClientTransport): void {
    if (!this.connected.delete(client.peerId)) return;
    this.memoryHost.emitPeerDisconnect(client.peerId);
  }

  deliverToPeer(peerId: string, raw: string): void {
    this.clients.get(peerId)?.receive(raw);
  }

  deliverToHost(peerId: string, raw: string): void {
    this.memoryHost.receive(peerId, raw);
  }

  closeFromHost(peerId: string): void {
    this.clients.get(peerId)?.failFromHost();
  }
}

export class MemoryClientTransport implements LanClientTransport {
  readonly peerId: string;
  private readonly hub: MemoryLanHub;
  private open = false;
  private readonly messageEvents = new Emitter<[string]>();
  private readonly openEvents = new Emitter<[]>();
  private readonly closeEvents = new Emitter<[]>();
  private readonly errorEvents = new Emitter<[unknown]>();

  constructor(hub: MemoryLanHub, peerId: string) {
    this.hub = hub;
    this.peerId = peerId;
  }

  get isOpen(): boolean {
    return this.open;
  }

  connect(): void {
    if (this.open) return;
    this.open = true;
    this.hub.attach(this);
    this.openEvents.emit();
  }

  send(raw: string): void {
    if (!this.open) return;
    this.hub.deliverToHost(this.peerId, raw);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.hub.detach(this);
    this.closeEvents.emit();
  }

  failFromHost(): void {
    if (!this.open) return;
    this.open = false;
    this.hub.detach(this);
    this.errorEvents.emit(new Error("HOST_CLOSED"));
    this.closeEvents.emit();
  }

  receive(raw: string): void {
    if (this.open) this.messageEvents.emit(raw);
  }

  onMessage(handler: (raw: string) => void): () => void {
    return this.messageEvents.on(handler);
  }

  onOpen(handler: () => void): () => void {
    return this.openEvents.on(handler);
  }

  onClose(handler: () => void): () => void {
    return this.closeEvents.on(handler);
  }

  onError(handler: (error: unknown) => void): () => void {
    return this.errorEvents.on(handler);
  }
}

export class MemoryHostTransport implements LanHostTransport {
  private readonly hub: MemoryLanHub;
  private started = false;
  private readonly connectEvents = new Emitter<[string]>();
  private readonly disconnectEvents = new Emitter<[string]>();
  private readonly messageEvents = new Emitter<[string, string]>();

  constructor(hub: MemoryLanHub) {
    this.hub = hub;
  }

  start(): void {
    this.started = true;
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    for (const peerId of this.hub.getPeerIds()) this.disconnect(peerId);
  }

  sendTo(peerId: string, raw: string): void {
    if (this.started) this.hub.deliverToPeer(peerId, raw);
  }

  broadcast(raw: string): void {
    if (!this.started) return;
    for (const peerId of this.hub.getPeerIds()) this.hub.deliverToPeer(peerId, raw);
  }

  disconnect(peerId: string): void {
    this.hub.closeFromHost(peerId);
  }

  receive(peerId: string, raw: string): void {
    if (this.started) this.messageEvents.emit(peerId, raw);
  }

  emitPeerConnect(peerId: string): void {
    this.connectEvents.emit(peerId);
  }

  emitPeerDisconnect(peerId: string): void {
    this.disconnectEvents.emit(peerId);
  }

  onPeerConnect(handler: (peerId: string) => void): () => void {
    return this.connectEvents.on(handler);
  }

  onPeerDisconnect(handler: (peerId: string) => void): () => void {
    return this.disconnectEvents.on(handler);
  }

  onPeerMessage(handler: (peerId: string, raw: string) => void): () => void {
    return this.messageEvents.on(handler);
  }
}
