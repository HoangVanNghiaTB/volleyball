# Bóng chuyền 3D: 2 đấu 2 và 1 đấu 1

Game bóng chuyền 3D tối giản chạy trên trình duyệt: chơi với bot, hoặc chơi online với bạn bè.
Đồ họa kiểu hoạt hình viền đen, ba khung cảnh: công viên, nhà thi đấu, sân lớn (chọn ở menu).

## Chạy trên máy

```
npm install
npm run dev
```

## Chơi online

```
npm run online
```

Lệnh này đóng gói game rồi mở máy chủ ở cổng 3000, và in ra địa chỉ để mở:

1. Trên máy này mở `http://localhost:3000`. Máy khác **cùng mạng Wi-Fi** mở địa chỉ dạng `http://192.168.x.x:3000`.
2. Một người bấm **Chơi online → Tạo phòng** và gửi mã 4 chữ cho bạn bè; người kia nhập mã rồi **Vào phòng**.
3. Chọn ghế (cùng đội hoặc đối đầu). Thiếu người thì chủ phòng bấm **+ Bot**; đủ ghế mới **Bắt đầu** được.

Lần đầu Windows có thể hỏi cho phép Node.js qua tường lửa: chọn cho phép ở mạng riêng thì máy khác mới vào được.
Tắt máy chủ bằng Ctrl+C.

Hiện chỉ hợp chơi trong cùng mạng. Chưa đưa lên internet và chưa bù độ trễ.

Khi đang sửa code: chạy `npm run dev` và thêm một cửa sổ chạy `node server/index.js`.

## Lệnh khác

| Lệnh | Tác dụng |
|---|---|
| `npm test` | Chạy test logic game |
| `npm run build` | Đóng gói vào `dist/` để đưa lên máy chủ web |
| `npm run build:single` | Thêm `dist/bong-chuyen.html`, một file duy nhất mở thẳng được |
| `npm run build:web` | `dist-web/bong-chuyen.html` nhẹ, tải Three.js từ CDN, dùng để đăng lên web |

Thông số chỉnh cảm giác chơi nằm trong `src/config.js`. Kế hoạch ở `ke_hoach_phat_trien.md`.
