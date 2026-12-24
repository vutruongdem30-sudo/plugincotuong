# WebRTC Voice Call Plugin v6.1 (Cờ Tướng / Cờ Vua Online)

Plugin gọi thoại WebRTC **chỉ hiển thị và cho phép đúng 2 người thi đấu** trong phòng cờ sử dụng micro; **ẩn hoàn toàn ở trang chủ và với khán giả**.

## Cấu trúc thư mục
- `package.json`: Khai báo phụ thuộc (`express`, `socket.io`, `cors`).
- `server.js`: Máy chủ báo hiệu WebRTC (chặn `spectator`/khách và giới hạn tối đa 2 kỳ thủ/phòng).
- `public/voice-plugin.js`: Script nhúng vào trang cờ tướng/cờ vua (mặc định ẩn cho đến khi được gọi `setContext`).

## Cách chạy trên máy hoặc Render
```bash
npm install
npm start
```
Health check route cho Render: `GET /ping` -> `OK`.

## Cách nhúng vào trang cờ tướng online
```html
<script src="https://TEN-SERVER-CUA-BAN/voice-plugin.js"></script>
```

Sau đó gọi API theo trạng thái ván đấu:
```javascript
// 1. Khi người dùng là kỳ thủ Đỏ/Đen đang trong phòng thi đấu
window.VoicePlugin?.setContext({
    roomId: currentRoomId,
    role: mySide, // 'red' hoặc 'black' (hoặc 'player' / 'white')
    inMatch: true
});

// 2. Khi người dùng là khán giả xem ván đấu
window.VoicePlugin?.setContext({
    roomId: currentRoomId,
    role: 'spectator',
    inMatch: false
});

// 3. Khi quay về trang chủ / sảnh chờ
window.VoicePlugin?.hide();
```
