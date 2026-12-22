# Cờ Tướng Online - ShowToast TTS Plugin (Node.js + Render)

API và Plugin đọc thông báo `showToast(...)` bằng giọng tiếng Việt (Google TTS server-side proxy + fallback `speechSynthesis`).

## Cấu trúc thư mục
- `package.json`: Khai báo dependencies (`cors`, `express`) và script khởi động.
- `server.js`: Backend API `/api/prepare`, `/api/tts`, `/health` và trang demo `/`.
- `public/plugin.js`: Plugin tự động móc vào `window.showToast(...)`, xếp hàng đợi, lọc trùng và có nút bật/tắt giọng nhỏ gọn.

## Triển khai trên Render
1. Đẩy thư mục này lên GitHub repository.
2. Tạo **New Web Service** trên Render, kết nối repo.
3. Build Command: `npm install`
4. Start Command: `npm start`

## Chèn vào Cờ Tướng Online
Thêm thẻ sau trước `</body>` trong `index.html`:
```html
<script src="https://ten-app-cua-ban.onrender.com/plugin.js"></script>
```
