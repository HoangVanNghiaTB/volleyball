# Bóng chuyền 3D: 2 đấu 2 và 1 đấu 1

Game bóng chuyền 3D tối giản chạy trên trình duyệt: bạn và một bot đồng đội đấu hai bot.

## Chạy trên máy

```
npm install
npm run dev
```

## Lệnh khác

| Lệnh | Tác dụng |
|---|---|
| `npm test` | Chạy test logic game |
| `npm run build` | Đóng gói vào `dist/` để đưa lên máy chủ web |
| `npm run build:single` | Thêm `dist/bong-chuyen.html`, một file duy nhất mở thẳng được |
| `npm run build:web` | `dist-web/bong-chuyen.html` nhẹ, tải Three.js từ CDN, dùng để đăng lên web |

Thông số chỉnh cảm giác chơi nằm trong `src/config.js`. Kế hoạch ở `ke_hoach_phat_trien.md`.
