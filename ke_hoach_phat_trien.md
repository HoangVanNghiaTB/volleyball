# Kế hoạch phát triển: game bóng chuyền web 3D 2v2

Dựa trên [tài liệu thiết kế](just_volleyball_gameplay_va_do_hoa_toi_gian.md). Chỗ nào hai bản khác nhau thì theo kế hoạch này.

## 1. Quyết định đã chốt

| Hạng mục | Chọn |
|---|---|
| Nền tảng | Web trên PC, bàn phím và chuột |
| Người làm | Một người, mới làm game |
| Chế độ bản đầu | 2v2 offline: 1 người chơi + 3 bot |
| Làm sau | Online, 3v3, 6v6, tay cầm, tùy chỉnh nhân vật |
| 1v1 | Ban đầu bỏ, sau đó làm lại: sân 9 × 4,5 m, một người chạm 3 lần, set 11 điểm, quả đưa lên bổng hơn |

### Công nghệ

- **JavaScript + Three.js** để vẽ 3D.
- **Vite** để chạy thử và đóng gói.
- **Vật lý tự viết**, không dùng thư viện: chỉ cần trọng lực, nảy sân, chạm lưới và vùng tiếp xúc. Tự viết thì dễ chỉnh cảm giác bóng và tính trước được điểm rơi.
- **Nhân vật ghép từ khối đơn giản** (capsule, hộp, cầu); tay là 2 quả cầu rời. Animation tối giản, làm bằng code. Không cần học Blender hay rig.
- **HUD và menu bằng HTML/CSS.**

## 2. Phạm vi bản hoàn chỉnh

**Có:**
- Phát bóng (cao tay và nhảy phát), đỡ, chuyền, đập, đẩy nhẹ.
- Chắn bóng và lao cứu bóng ở mức cơ bản.
- Luật và tính điểm.
- Bot 3 mức độ khó.
- Menu, tạm dừng, màn hình kết thúc, chế độ luyện tập.
- Âm thanh, bóng đổ, 2 góc camera.

**Để sau:** Online (giai đoạn 9), 3v3, 6v6, tay cầm, tùy chỉnh nhân vật, float serve, các kiểu chuyền riêng (quick, back, short), replay, đổi phím, nhiều sân.

## 3. Luật và thông số ban đầu

Đây là số khởi điểm, sẽ chỉnh khi chơi thử.

| Thông số | Giá trị |
|---|---|
| Sân và lưới | Xem bảng "Thông số sân" bên dưới |
| Điểm mỗi set | 15, hơn ít nhất 2 điểm |
| Số set | 1 (tùy chọn 3) |
| Số chạm | Tối đa 3 mỗi đội |
| Chạm liên tiếp | Cấm, trừ sau khi chắn |
| Chắn | Không tính vào 3 chạm |
| Phát bóng | Đổi người phát mỗi khi đội giành lại quyền phát |

Chạm lưới bằng người và lấn sân: **chặn bằng ranh giới di chuyển**, không bắt lỗi. Bóng chạm lưới vẫn có vật lý bình thường.

### Thông số sân

| Thông số | Sân 2v2 (bản đầu) | Sân 6v6 (làm sau) |
|---|---|---|
| Dài × rộng | 12 × 6 m | 18 × 9 m |
| Mỗi bên | 6 × 6 m | 9 × 9 m |
| Vạch tấn công, tính từ vạch giữa | 2 m | 3 m |
| Khu sau vạch tấn công | 4 m | 6 m |
| Chiều cao lưới | 2,24 m (chỉnh khi chơi thử) | 2,43 m (nam), 2,24 m (nữ) |
| Khoảng trống quanh sân | 3 m (hình mẫu ghi 2–5 m) | 3 m trở lên |
| Khu phát bóng | Sau vạch cuối sân, suốt chiều rộng | Như bên trái |

- **Vạch cần vẽ:** biên dọc, biên ngang, vạch giữa, hai vạch tấn công. Vạch đứt cách biên dọc 1,25 m (theo hình sân 6 × 12) chỉ để trang trí.
- **Cột và ăng-ten:** hai cột ngoài biên dọc; hai ăng-ten đỏ trên lưới, thẳng với biên dọc. Bóng chạm ăng-ten hoặc qua lưới ngoài ăng-ten là lỗi.
- **Vùng di chuyển:** nhân vật được chạy ra khoảng trống để cứu bóng, nhưng không được sang bên kia vạch giữa.
- **Vạch tấn công ở 2v2:** chỉ vẽ, không áp luật hạn chế hàng sau.
- **Khu phát bóng:** hình sân 9 × 18 ghi rộng 3 m; kế hoạch dùng suốt chiều rộng sân theo luật FIVB hiện hành.
- Các số này đặt trong `config.js` thành hai mẫu sân để đổi mà không sửa code khác.
- 3v3 (làm sau) chọn một trong hai cỡ sân sau khi chơi thử.

### Điều khiển

| Phím | Chức năng |
|---|---|
| WASD | Di chuyển |
| Shift | Chạy nhanh |
| Space | Nhảy |
| Chuột | Ngắm điểm trên sân |
| Chuột trái | Phát / đỡ (dưới đất) / đập (trên không) |
| E | Chuyền |
| Chuột phải | Chắn (trên không) / lao cứu (dưới đất) |
| C | Đổi camera |
| Esc | Tạm dừng |

## 4. Cấu trúc code

```text
src/
  main.js          khởi động, vòng lặp game
  config.js        mọi thông số chỉnh được
  input.js         bàn phím, chuột
  physics/ball.js  quỹ đạo, va chạm, dự đoán điểm rơi
  player/          di chuyển, trạng thái, vùng tiếp xúc
  ai/bot.js        quyết định của bot
  rules/match.js   lượt bóng, lỗi, điểm, set
  render/          sân, nhân vật, camera, animation
  ui/              HUD, menu
  audio.js         âm thanh
```

Ba nguyên tắc nên giữ từ đầu (cũng là phần chuẩn bị cho online):
1. **Logic tách khỏi hình ảnh:** `physics`, `player`, `rules` không phụ thuộc Three.js.
2. **Vật lý chạy bước cố định 60 lần/giây**, để máy nhanh hay chậm bóng đều bay như nhau.
3. **Bot và người dùng chung một dạng lệnh** (di chuyển, nhảy, đánh, điểm ngắm). Bot chỉ là một nguồn lệnh khác bàn phím.

## 5. Các giai đoạn

Làm lần lượt. Chỉ sang giai đoạn sau khi đạt "Xong khi". Thời gian là ước lượng thô cho khoảng 10 giờ mỗi tuần.

| # | Giai đoạn | Việc chính | Xong khi | Thời gian |
|---|---|---|---|---|
| 0 | Khung dự án | Vite + Three.js, sân, lưới, camera, ánh sáng | Mở trình duyệt thấy sân 3D | 1 tuần |
| 1 | Di chuyển | WASD, chạy nhanh, nhảy, ranh giới sân, ngắm chuột | Điều khiển mượt, dấu ngắm đúng chỗ chuột | 1 tuần |
| 2 | Vật lý bóng | Trọng lực, nảy, chạm lưới, trong/ngoài sân, dấu điểm rơi | Bấm phím thả bóng, bóng rơi đúng dấu, không xuyên lưới | 1–2 tuần |
| 3 | Chạm bóng | Vùng tiếp xúc, đỡ, chuyền, đập, đẩy nhẹ, chất lượng theo thời điểm | Tự tung bóng và đỡ, đập qua lưới được đều tay | 2–3 tuần |
| 4 | Trận đấu | Phát bóng, đếm chạm, lỗi, điểm, đổi phát, set, HUD | Chơi trọn một set (đối thủ chưa cần thông minh) | 1–2 tuần |
| 5 | Bot | Chạy đến điểm rơi, chia vai đỡ/chuyền/đập, phát, độ khó | Chơi một set 2v2 thấy có pha qua lại | 2–3 tuần |
| 6 | Chắn và cứu bóng | Chắn, lao người, thời gian đứng dậy, bot biết dùng | Chắn và cứu được, dùng sai thì bị thiệt | 1–2 tuần |
| 7 | Animation và camera | Tối giản: đổi vị trí 2 tay và nghiêng thân cho đỡ, chuyền, đập, chắn, lao | Nhìn tư thế là biết đang làm gì, bóng ít bị khuất | 1 tuần |
| 8 | Hoàn thiện | Menu, luyện tập, âm thanh, bảng màu, bóng đổ, đưa lên web | Người khác mở link và chơi được không cần giải thích | 2 tuần |

**Tổng bản offline: khoảng 12–17 tuần.**

### Giai đoạn 9: Online (sau khi bản offline chơi tốt)

| Bước | Việc chính | Xong khi |
|---|---|---|
| 9.1 | Máy chủ Node.js + WebSocket, chạy `physics` và `rules` trên máy chủ | Hai trình duyệt thấy cùng một quả bóng và tỉ số |
| 9.2 | Tạo phòng, mã mời, chọn đội, bot lấp chỗ trống | 2–4 người vào chung một trận |
| 9.3 | Bù độ trễ: dự đoán di chuyển phía người chơi, nội suy người khác và bóng | Chơi qua internet không giật khó chịu |
| 9.4 | Đưa máy chủ lên mạng, xử lý mất kết nối | Bạn bè ở nơi khác vào chơi được |

**Tình trạng:** xong 9.1 và 9.2 (chơi trong cùng mạng). 9.3 mới có nội suy trạng thái, chưa dự đoán di chuyển của mình.
9.4 mới có xử lý mất kết nối (bot vào thay), chưa đưa lên internet.

Ước lượng thô thêm **6–10 tuần**; đây là phần khó nhất với người mới. Máy chủ quyết định bóng và điểm, trình duyệt chỉ gửi lệnh điều khiển.

Mốc quan trọng nhất là **hết giai đoạn 3**. Nếu đỡ và đập chưa "đã tay" thì chỉnh tiếp ở đó, đừng vội làm bot hay đồ họa.

## 6. Bot hoạt động thế nào

1. Khi bóng bay sang, tính điểm rơi.
2. Người ở gần hơn nhận chạm 1, người còn lại chạy ra vị trí chuyền.
3. Chạm 2 chuyền cho đồng đội, chạm 3 đập vào chỗ trống.
4. Khi đối thủ chuẩn bị đập, một người lên chắn, người kia lùi thủ.
5. Độ khó chỉnh bằng **độ trễ phản ứng** và **độ lệch khi ngắm**.

Với bot đồng đội: nếu bóng rơi trong tầm của người chơi thì bot nhường.

## 7. Rủi ro

| Rủi ro | Cách xử lý |
|---|---|
| Khó canh độ cao bóng trong 3D | Bóng đổ dưới bóng + dấu điểm rơi ngay từ giai đoạn 2 |
| Hay hụt bóng, khó chịu | Làm vùng tiếp xúc rộng trước, thu hẹp dần |
| Bot đồng đội tranh bóng | Luật chia người nhận rõ ràng (mục 6) |
| Làm một mình dễ nản | Mỗi giai đoạn đều chạy được và chơi thử được |
| Ôm thêm tính năng | Ý mới ghi vào mục "Để sau", chưa làm |

## 8. Bước tiếp theo

Máy đã có Node.js, npm và Git. Bắt đầu giai đoạn 0: tạo dự án, cài Three.js, dựng sân.
