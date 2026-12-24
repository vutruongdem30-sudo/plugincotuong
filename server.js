const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(express.static(path.join(__dirname, 'public')));

// Route kiểm tra trạng thái server (hữu ích khi deploy trên Render)
app.get('/ping', (req, res) => res.send('OK'));

// Lưu danh sách tối đa 2 kỳ thủ được phép dùng mic trong mỗi phòng
// Cấu trúc: Map<roomId, Set<socketId>>
const roomPlayers = new Map();

function isAuthorizedPlayer(socket, roomId) {
    if (!roomId || socket.data.roomId !== roomId) return false;
    const players = roomPlayers.get(roomId);
    return !!(players && players.has(socket.id));
}

function leaveCurrentRoom(socket) {
    const oldRoomId = socket.data.roomId;
    if (!oldRoomId) return;

    socket.leave(oldRoomId);
    const players = roomPlayers.get(oldRoomId);
    if (players) {
        players.delete(socket.id);
        if (players.size === 0) {
            roomPlayers.delete(oldRoomId);
        }
    }

    socket.to(oldRoomId).emit('opponent-left');
    socket.data.roomId = null;
    socket.data.role = null;
    console.log(`Socket ${socket.id} đã rời phòng thoại: ${oldRoomId}`);
}

io.on('connection', (socket) => {
    console.log('Kết nối mới:', socket.id);

    socket.on('join-room', (payload) => {
        const rawRoomId = typeof payload === 'string' ? payload : payload?.roomId;
        const role = typeof payload === 'object' ? String(payload?.role || '').toLowerCase().trim() : '';

        if (!rawRoomId) return;
        const cleanRoomId = String(rawRoomId).trim();
        if (!cleanRoomId) return;

        // Khán giả / người ngoài tuyệt đối không được tham gia phòng thoại
        if (role !== 'player' && role !== 'red' && role !== 'black' && role !== 'white') {
            socket.emit('voice-forbidden', { message: 'Chỉ 2 người đấu cờ mới được dùng mic.' });
            return;
        }

        // Nếu đang ở phòng cũ khác phòng mới thì rời phòng cũ trước
        if (socket.data.roomId && socket.data.roomId !== cleanRoomId) {
            leaveCurrentRoom(socket);
        }

        // Nếu đã ở đúng phòng này rồi thì bỏ qua để tránh đếm trùng
        if (socket.data.roomId === cleanRoomId && isAuthorizedPlayer(socket, cleanRoomId)) {
            return;
        }

        let players = roomPlayers.get(cleanRoomId);
        if (!players) {
            players = new Set();
            roomPlayers.set(cleanRoomId, players);
        }

        // Chỉ cho phép đúng 2 người chơi trong phòng thoại
        if (players.size >= 2) {
            socket.emit('room-full', { message: 'Chỉ 2 người đấu cờ mới được sử dụng mic.' });
            return;
        }

        players.add(socket.id);
        socket.join(cleanRoomId);
        socket.data.roomId = cleanRoomId;
        socket.data.role = role;

        console.log(`Kỳ thủ ${socket.id} (${role}) đã vào phòng thoại: ${cleanRoomId} (${players.size}/2)`);

        if (players.size === 1) {
            socket.emit('waiting-opponent');
        } else if (players.size === 2) {
            socket.emit('ready-to-call');
            socket.to(cleanRoomId).emit('opponent-joined');
        }
    });

    socket.on('leave-room', () => {
        leaveCurrentRoom(socket);
    });

    // Chặn toàn bộ tín hiệu WebRTC nếu người gửi không nằm trong danh sách 2 kỳ thủ của phòng
    socket.on('webrtc-offer', ({ roomId, offer }) => {
        if (!isAuthorizedPlayer(socket, roomId) || !offer) return;
        socket.to(roomId).emit('webrtc-offer', { offer });
    });

    socket.on('webrtc-answer', ({ roomId, answer }) => {
        if (!isAuthorizedPlayer(socket, roomId) || !answer) return;
        socket.to(roomId).emit('webrtc-answer', { answer });
    });

    socket.on('webrtc-ice-candidate', ({ roomId, candidate }) => {
        if (!isAuthorizedPlayer(socket, roomId) || !candidate) return;
        socket.to(roomId).emit('webrtc-ice-candidate', { candidate });
    });

    socket.on('disconnect', () => {
        leaveCurrentRoom(socket);
        console.log('Ngắt kết nối:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`WebRTC Voice Server v6.1 đang chạy tại: http://localhost:${PORT}`);
});
