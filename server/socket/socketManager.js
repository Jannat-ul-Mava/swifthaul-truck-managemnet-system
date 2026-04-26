let io;

const initSocket = (httpServer) => {
  const { Server } = require('socket.io');
  io = new Server(httpServer, {
    cors: {
      origin:      process.env.CLIENT_URL || 'http://127.0.0.1:5500',
      methods:     ['GET', 'POST'],
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);

    socket.on('join', ({ role, userId, driverId }) => {
      socket.join('global');
      if (role === 'admin')            socket.join('admins');
      if (role === 'driver' && driverId) socket.join('driver:' + driverId);
      if (userId)                      socket.join('user:' + userId);
    });

    socket.on('disconnect', () => {
      console.log('Socket disconnected:', socket.id);
    });
  });

  return io;
};

const emitLoadUpdate = (data) => {
  if (io) io.to('global').emit('load:update', data);
};

const emitToDriver = (driverId, event, data) => {
  if (io) io.to('driver:' + driverId).emit(event, data);
};

const getIO = () => io;

module.exports = { initSocket, emitLoadUpdate, emitToDriver, getIO };
