/* ══════════════════════════════════════
   SOCKET.IO REAL-TIME MANAGER
══════════════════════════════════════ */
const SocketManager = {
  _socket: null,
  _handlers: [],

  connect() {
    if (this._socket?.connected) return;
    this._socket = io('http://localhost:5000', {
      auth: { token: Auth.token },
      transports: ['websocket','polling'],
    });

    this._socket.on('connect', () => {
      console.log('Socket connected');
      if (Auth.isLoggedIn()) {
        this._socket.emit('join', {
          role:     Auth.user.role,
          userId:   Auth.user.id,
          driverId: Auth.user.driver_id,
        });
      }
    });

    this._socket.on('load:update', (data) => {
      // Notify all registered handlers
      this._handlers.forEach(fn => fn(data));
      // Show toast for live updates
      const msgs = {
        LOAD_CREATED:  'New load created',
        LOAD_ASSIGNED: 'A load has been assigned',
        STATUS_UPDATED:'Load status updated',
      };
      if (msgs[data.type]) showToast(msgs[data.type], 'info');
    });

    this._socket.on('disconnect', () => console.log('Socket disconnected'));
    this._socket.on('connect_error', (e) => console.warn('Socket error:', e.message));
  },

  disconnect() {
    if (this._socket) { this._socket.disconnect(); this._socket = null; }
    this._handlers = [];
  },

  onLoadUpdate(fn) { this._handlers.push(fn); },

  removeHandler(fn) {
    this._handlers = this._handlers.filter(h => h !== fn);
  }
};
