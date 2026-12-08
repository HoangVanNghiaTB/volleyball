# Tài liệu tham khảo Gameplay và định hướng đồ họa

## Game bóng chuyền 3D phong cách tối giản, lấy cảm hứng từ Just Volleyball

**Phiên bản:** 1.0\
**Mục đích:** Mô tả gameplay, cách chơi và định hướng hình ảnh để làm
tài liệu tham khảo khi thiết kế hoặc phát triển một game bóng chuyền
3D.\
**Lưu ý:** Đây là tài liệu thiết kế tham khảo, không phải tài liệu kỹ
thuật nội bộ hay bản sao chính xác mã nguồn của Just Volleyball. Các
thông số gameplay cần được kiểm thử và cân bằng trong quá trình phát
triển.

------------------------------------------------------------------------

# 1. Tổng quan

## 1.1. Ý tưởng cốt lõi

Game bóng chuyền 3D nhiều người chơi, trong đó người chơi trực tiếp điều
khiển một vận động viên trên sân. Trọng tâm trải nghiệm là:

-   Di chuyển đến vị trí phù hợp để đón bóng.
-   Chủ động chọn hướng đưa bóng bằng con trỏ hoặc hướng ngắm.
-   Thực hiện các kỹ thuật chuyền, đỡ, đập, chắn và cứu bóng.
-   Phối hợp với đồng đội để tổ chức một pha tấn công.
-   Đọc tình huống và phản ứng trước đối thủ.

Game ưu tiên cảm giác điều khiển chính xác, nhịp trận đấu rõ ràng và khả
năng tạo ra những pha bóng bất ngờ. Không đặt trọng tâm vào kỹ năng nhân
vật kiểu RPG hoặc hiệu ứng hình ảnh phức tạp.

## 1.2. Trụ cột thiết kế

1.  **Dễ hiểu, khó thành thạo:** Người mới hiểu mục tiêu và thao tác cơ
    bản nhanh; người chơi giỏi có thể cải thiện qua căn thời điểm, vị
    trí và hướng bóng.
2.  **Người chơi làm chủ hành động:** Hạn chế tự động hóa quá mức. Vị
    trí, thời điểm và hướng ngắm phải có ảnh hưởng rõ ràng.
3.  **Bóng phải đáng tin cậy:** Quỹ đạo, tốc độ, độ nảy và va chạm cần
    nhất quán, dễ đọc.
4.  **Đồng đội tạo nên chiến thuật:** Chuyền bóng và di chuyển không
    bóng quan trọng ngang với cú đập.
5.  **Hình ảnh phục vụ gameplay:** Sân, bóng, nhân vật và điểm rơi phải
    dễ nhìn; tránh hiệu ứng che khuất thông tin.

## 1.3. Đối tượng và nền tảng tham khảo

-   Nền tảng mục tiêu: PC.
-   Điều khiển chính: Bàn phím và chuột.
-   Điều khiển mở rộng: Tay cầm.
-   Góc nhìn: Camera 3D theo dõi nhân vật hoặc khu vực thi đấu.
-   Quy mô trận đấu: Có thể hỗ trợ 1v1, 2v2, 3v3 và 6v6 tùy phạm vi dự
    án.

------------------------------------------------------------------------

# 2. Vòng lặp gameplay

Một lượt bóng cơ bản gồm các giai đoạn:

1.  **Phát bóng:** Một đội đưa bóng vào cuộc.
2.  **Đỡ bước một:** Đội nhận bóng di chuyển và đưa bóng lên.
3.  **Chuyền hai:** Đồng đội điều phối bóng đến vị trí tấn công thuận
    lợi.
4.  **Tấn công:** Người chơi nhảy và đánh bóng qua lưới.
5.  **Phòng thủ:** Đội bên kia di chuyển, chắn hoặc cứu bóng.
6.  **Kết thúc lượt:** Một đội ghi điểm khi bóng chạm sân hợp lệ hoặc
    đối phương phạm lỗi.
7.  **Đổi quyền phát bóng:** Trận đấu tiếp tục theo luật đã chọn.

### Sơ đồ lượt bóng

``` text
Phát bóng
   |
   v
Đội nhận bóng
   |
   v
Đỡ bước một
   |
   v
Chuyền hai
   |
   v
Tấn công qua lưới
   |
   v
Đối thủ phòng thủ
   |
   +------> Bóng còn trong cuộc? ------ Có ------> Tổ chức pha bóng tiếp
   |                                      |
   |                                      Không
   v                                      v
Kết thúc lượt <---------------------- Ghi điểm / lỗi
   |
   v
Chuẩn bị lượt phát tiếp theo
```

## 2.1. Mục tiêu trận đấu

Mục tiêu là ghi điểm bằng cách đưa bóng chạm phần sân hợp lệ của đối
phương hoặc khiến đối phương không thể trả bóng đúng luật.

Có thể cung cấp các preset luật:

-   **Casual:** Trận ngắn, luật đơn giản, phù hợp chơi nhanh.
-   **Standard:** Luật bóng chuyền phổ thông.
-   **Custom:** Chủ phòng tùy chỉnh số điểm, số set, số người và một số
    điều kiện trận đấu.

Không nên đưa quá nhiều luật tùy chỉnh vào phiên bản đầu tiên. Ưu tiên
một chế độ tiêu chuẩn hoạt động ổn định.

------------------------------------------------------------------------

# 3. Cơ chế điều khiển nhân vật

## 3.1. Di chuyển

Nhân vật di chuyển tự do trong phạm vi sân đội mình, trừ những giới hạn
do luật hoặc trạng thái trận đấu quy định.

Các yêu cầu:

-   Tăng tốc và giảm tốc có độ trễ nhẹ để nhân vật không đổi hướng quá
    đột ngột.
-   Tốc độ chạy phải đủ để đón bóng nhưng không khiến mọi pha bóng đều
    dễ cứu.
-   Có thể di chuyển ngang, tiến, lùi và chạy chéo.
-   Nhân vật cần xoay thân hợp lý theo hướng di chuyển hoặc hướng bóng.
-   Khi đang nhảy hoặc lao người, khả năng đổi hướng bị giới hạn.

## 3.2. Hướng ngắm

Con trỏ chuột xác định hướng hoặc vị trí mục tiêu của pha chạm bóng.

Nguyên tắc đề xuất:

-   Hiển thị điểm ngắm rõ ràng trên mặt sân hoặc trong không gian.
-   Khi bóng ở gần nhân vật, điểm ngắm có thể được chiếu lên mặt phẳng
    phù hợp để người chơi dễ dự đoán.
-   Hướng bóng chịu ảnh hưởng bởi hướng ngắm, thời điểm tiếp xúc, trạng
    thái cơ thể và loại kỹ thuật.
-   Không để hướng bóng phụ thuộc hoàn toàn vào con trỏ; cần có sai số
    hợp lý dựa trên chất lượng thao tác và tình huống.
-   Cung cấp tùy chọn hỗ trợ ngắm cho người mới, nhưng không tự động
    chọn mục tiêu thay người chơi.

## 3.3. Bộ điều khiển bàn phím và chuột đề xuất

Bảng dưới đây là **bố cục mặc định đề xuất cho một game mới**, không
khẳng định là keybind chính thức của Just Volleyball.

  -----------------------------------------------------------------------
  Thao tác                Phím / nút đề xuất      Chức năng
  ----------------------- ----------------------- -----------------------
  Di chuyển               W, A, S, D              Di chuyển trên sân

  Hướng ngắm              Chuột                   Chọn hướng hoặc điểm
                                                  mục tiêu

  Đỡ bóng                 Chuột trái              Thực hiện đỡ bóng khi ở
                                                  trạng thái phù hợp

  Đập bóng                Chuột trái khi trên     Tấn công khi bóng trong
                          không                   tầm

  Chuyền                  E                       Thực hiện chuyền hai

  Chắn bóng               Chuột phải khi gần lưới Đưa tay chắn bóng
                          / trên không            

  Cứu bóng                Chuột phải khi ở mặt    Lao người cứu bóng
                          đất                     

  Nhảy                    Space                   Nhảy; có thể giữ để
                                                  điều chỉnh lực nếu
                                                  thiết kế hỗ trợ

  Tăng tốc                Shift                   Chạy nhanh trong thời
                                                  gian ngắn

  Đổi camera              C                       Chuyển góc camera

  Phóng to / thu nhỏ      Con lăn chuột           Điều chỉnh khoảng cách
                                                  camera

  Bảng điểm               Tab                     Xem điểm và trạng thái
                                                  trận
  -----------------------------------------------------------------------

Nên cho phép người chơi đổi toàn bộ phím, điều chỉnh độ nhạy chuột và
bật/tắt đảo trục.

## 3.4. Trạng thái điều khiển

Nhân vật có thể ở một trong các trạng thái:

-   Idle: Đứng chờ.
-   Move: Di chuyển.
-   Sprint: Tăng tốc.
-   Jumping: Đang bật nhảy.
-   Airborne: Đang ở trên không.
-   Landing: Tiếp đất.
-   Receiving: Đỡ bóng.
-   Setting: Chuyền bóng.
-   Attacking: Đập bóng.
-   Blocking: Chắn bóng.
-   Diving: Lao người cứu bóng.
-   Recovery: Đứng dậy hoặc phục hồi sau hành động.

Các trạng thái cần chuyển đổi mượt mà, tránh khóa điều khiển quá lâu.
Tuy nhiên, mỗi kỹ thuật vẫn cần thời gian chuẩn bị và kết thúc để người
chơi phải lựa chọn đúng thời điểm.

------------------------------------------------------------------------

# 4. Các kỹ thuật bóng chuyền

## 4.1. Serve -- Phát bóng

Phát bóng bắt đầu lượt thi đấu.

Luồng thao tác:

1.  Nhân vật đứng trong khu vực phát bóng.
2.  Người chơi chọn hướng phát.
3.  Nhấn nút phát bóng.
4.  Nhân vật thực hiện động tác tung bóng và đánh bóng.
5.  Bóng bay qua lưới sang sân đối thủ.

Các biến thể có thể phát triển sau:

-   Underhand Serve: Phát bóng thấp.
-   Overhand Serve: Phát bóng cao tay.
-   Float Serve: Phát bóng ít xoáy, quỹ đạo khó đoán.
-   Jump Serve: Phát bóng khi bật nhảy.

Phiên bản đầu chỉ cần một hoặc hai kiểu phát bóng có cảm giác tốt.

## 4.2. Receive / Bump -- Đỡ bước một

Mục tiêu là kiểm soát bóng sau khi đối thủ phát hoặc tấn công.

Luồng thao tác:

1.  Đọc hướng và điểm rơi của bóng.
2.  Di chuyển vào vị trí đón bóng.
3.  Chọn hướng muốn đưa bóng tới.
4.  Nhấn nút đỡ khi bóng vào vùng tiếp xúc.
5.  Nhân vật thực hiện động tác đỡ và bóng được đưa đi.

Chất lượng đỡ bóng nên phụ thuộc vào:

-   Khoảng cách từ nhân vật đến điểm tiếp xúc.
-   Thời điểm bấm.
-   Tư thế nhân vật.
-   Tốc độ và hướng bóng đến.
-   Hướng ngắm.
-   Việc nhân vật đang di chuyển, đứng vững hay vừa kết thúc một hành
    động khác.

Đỡ tốt giúp bóng đến vị trí chuyền hai thuận lợi. Đỡ kém khiến bóng
lệch, thấp hoặc khó xử lý.

## 4.3. Set -- Chuyền hai

Mục tiêu là tạo điều kiện cho đồng đội tấn công.

Luồng thao tác:

1.  Người chơi xác định vị trí đồng đội.
2.  Chọn điểm ngắm.
3.  Nhấn nút chuyền.
4.  Nhân vật đưa tay lên và đẩy bóng.
5.  Bóng bay theo quỹ đạo phù hợp để đồng đội tiếp cận.

Các biến thể:

-   High Set: Chuyền cao, có nhiều thời gian lấy đà.
-   Quick Set: Chuyền nhanh, giảm thời gian phản ứng của đối thủ.
-   Back Set: Chuyền về phía sau người chuyền.
-   Short Set: Chuyền ngắn gần lưới.

Cần cân bằng giữa độ chính xác và tốc độ. Chuyền quá nhanh có thể khiến
đồng đội chưa kịp vào vị trí.

## 4.4. Spike -- Đập bóng

Đây là hành động tấn công chính.

Luồng thao tác:

1.  Di chuyển lấy đà.
2.  Nhảy đúng thời điểm.
3.  Quan sát vị trí bóng và lưới.
4.  Chọn hướng đánh.
5.  Nhấn nút tấn công khi bóng trong vùng tiếp xúc.
6.  Nhân vật vung tay và đánh bóng.

Các yếu tố quyết định chất lượng cú đập:

-   Thời điểm tiếp xúc.
-   Độ cao của bóng.
-   Vị trí nhân vật so với bóng và lưới.
-   Hướng ngắm.
-   Tốc độ và góc tiếp xúc.
-   Trạng thái nhân vật khi nhảy.

Các kiểu tấn công:

-   Power Spike: Đập mạnh.
-   Controlled Spike: Đập có kiểm soát.
-   Tip / Soft Attack: Đẩy bóng nhẹ qua chắn.
-   Cross-court: Đánh chéo sân.
-   Line Shot: Đánh dọc biên.

Không nên để cú đập mạnh luôn là lựa chọn tốt nhất. Đánh nhẹ vào khoảng
trống phải có giá trị chiến thuật.

## 4.5. Block -- Chắn bóng

Mục tiêu là ngăn hoặc làm giảm hiệu quả pha tấn công của đối thủ.

Luồng thao tác:

1.  Đứng gần lưới.
2.  Quan sát người tấn công và hướng bóng.
3.  Nhảy lên.
4.  Đưa tay lên chắn.
5.  Căn vị trí và thời điểm để bóng chạm tay chắn.

Chắn bóng cần phụ thuộc vào:

-   Khoảng cách đến lưới.
-   Thời điểm bật nhảy.
-   Vị trí tay so với quỹ đạo bóng.
-   Hướng tấn công của đối phương.

Chắn thành công có thể làm bóng bật về sân đối thủ hoặc giảm tốc độ để
đồng đội dễ cứu.

## 4.6. Dive -- Lao người cứu bóng

Dùng để cứu những quả bóng ở xa hoặc thấp.

Luồng thao tác:

1.  Xác định bóng nằm ngoài tầm đỡ thông thường.
2.  Chọn hướng lao.
3.  Nhấn nút Dive.
4.  Nhân vật lao về phía bóng và cố gắng tiếp xúc.
5.  Sau hành động, nhân vật cần thời gian đứng dậy.

Dive nên có rủi ro: nếu dùng sai thời điểm, người chơi có thể nằm trên
sân và không kịp tham gia pha bóng tiếp theo.

## 4.7. Dump -- Đánh bóng bất ngờ

Người chuyền có thể chủ động đưa bóng qua lưới thay vì chuyền cho đồng
đội. Đây là lựa chọn chiến thuật để tận dụng khoảng trống khi đối thủ
đang chờ một pha phối hợp.

------------------------------------------------------------------------

# 5. Vật lý bóng và vùng tiếp xúc

## 5.1. Các thuộc tính của bóng

Bóng cần có tối thiểu:

-   Vị trí 3D.
-   Vận tốc.
-   Gia tốc do trọng lực.
-   Hướng xoáy nếu game hỗ trợ.
-   Trạng thái đang bay, tiếp xúc, bật nảy hoặc nằm ngoài sân.
-   Va chạm với mặt sân, lưới, tay nhân vật và các bề mặt hợp lệ.

## 5.2. Nguyên tắc mô phỏng

-   Bóng phải có quỹ đạo dễ đọc và nhất quán.
-   Trọng lực tạo cảm giác bóng rơi tự nhiên.
-   Va chạm với sân cần có độ nảy phù hợp.
-   Va chạm với lưới cần làm thay đổi quỹ đạo hợp lý.
-   Pha đánh bóng phải tạo thay đổi vận tốc rõ ràng.
-   Không để bóng xuyên qua tay hoặc cơ thể trong các tình huống thông
    thường.

## 5.3. Vùng tiếp xúc

Mỗi kỹ thuật có vùng tiếp xúc riêng:

  Kỹ thuật   Vùng tiếp xúc
  ---------- -------------------------------
  Receive    Trước thân, khoảng ngang hông
  Set        Phía trên đầu
  Spike      Phía trước và cao hơn đầu
  Block      Phía trên đầu, gần lưới
  Dive       Vùng trước thân khi lao người

Nên dùng vùng tiếp xúc có kích thước phù hợp thay vì yêu cầu va chạm
chính xác tuyệt đối giữa mô hình tay và quả bóng. Điều này giúp thao tác
ổn định và giảm cảm giác hụt bóng vô lý.

## 5.4. Phản hồi cho người chơi

Cung cấp phản hồi ngắn gọn:

-   Điểm ngắm hoặc hướng bóng.
-   Bóng đang ở gần hay xa vùng tiếp xúc.
-   Trạng thái có thể thực hiện kỹ thuật.
-   Âm thanh khi chạm bóng.
-   Rung nhẹ camera hoặc tay cầm khi có pha bóng mạnh.

Tránh dùng quá nhiều đường sáng, vòng tròn phát sáng hoặc hiệu ứng hạt.

------------------------------------------------------------------------

# 6. Cách tính điểm và luật chơi

## 6.1. Luật cơ bản

-   Hai đội đứng ở hai phía lưới.
-   Một đội phát bóng để bắt đầu lượt.
-   Mỗi đội có tối đa ba lần chạm bóng để đưa bóng trở lại sân đối
    phương.
-   Chắn bóng không tính là một trong ba lần chạm theo luật bóng chuyền
    tiêu chuẩn.
-   Bóng chạm đất trong sân đối phương thì đội tấn công ghi điểm.
-   Đội đánh bóng ra ngoài hoặc phạm lỗi sẽ mất điểm.
-   Đội thắng lượt được ghi điểm và quyền phát bóng theo luật áp dụng.

## 6.2. Cấu trúc trận đấu

Đề xuất cho phiên bản đầu:

-   Mỗi set đến 15 hoặc 25 điểm.
-   Phải hơn đối thủ ít nhất 2 điểm.
-   Có thể chơi một set hoặc ba set.
-   Có thời gian nghỉ ngắn giữa các set.

Các giá trị trên nên được cấu hình trong chế độ Custom.

## 6.3. Các lỗi cần xử lý

-   Chạm bóng quá số lần cho phép.
-   Một người chạm bóng liên tiếp trái luật.
-   Đánh bóng ra ngoài.
-   Chạm lưới trong tình huống bị cấm.
-   Lấn sang sân đối phương trái luật.
-   Phát bóng sai lượt hoặc sai khu vực.
-   Không đưa bóng qua lưới hợp lệ.

Để phù hợp người mới, có thể hiển thị thông báo lỗi ngắn như "Out", "Net
Touch" hoặc "Too Many Hits".

------------------------------------------------------------------------

# 7. Đồ họa tối giản nhưng đầy đủ

## 7.1. Định hướng nghệ thuật

**Phong cách đề xuất: Minimal Stylized 3D.**

Mục tiêu không phải làm game trông sơ sài, mà là loại bỏ các chi tiết
trang trí không cần thiết để tập trung vào nhân vật, bóng và diễn biến
trận đấu.

Đặc điểm:

-   Hình khối sạch, dễ đọc.
-   Ít họa tiết và ít chi tiết trang trí.
-   Bảng màu giới hạn.
-   Chất liệu đơn giản, không quá bóng.
-   Ánh sáng mềm và ổn định.
-   Bóng đổ nhẹ để tạo cảm giác không gian.
-   Không dùng viền phát sáng dày hoặc hiệu ứng particle dày đặc.
-   Không dùng nền quá nhiều vật thể gây nhiễu.

## 7.2. Bảng màu đề xuất

  Thành phần       Màu gợi ý                      Mục đích
  ---------------- ------------------------------ -------------------------------
  Mặt sân          Xanh lá xám hoặc xanh cỏ dịu   Nền chính
  Đường biên       Trắng ngà                      Dễ nhận diện
  Lưới             Xám than                       Phân tách hai sân
  Bóng             Trắng ngà, có 2--3 mảng màu    Dễ theo dõi
  Nhân vật đội A   Một màu nhấn                   Phân biệt đội
  Nhân vật đội B   Màu nhấn khác                  Phân biệt đội
  Background       Xám sáng hoặc xanh nhạt        Không cạnh tranh với gameplay
  UI               Trắng, xám đậm, màu nhấn       Dễ đọc

Nên giới hạn bảng màu chính ở khoảng 5--7 màu. Màu nhấn chỉ dùng cho
đội, bóng hoặc trạng thái quan trọng.

## 7.3. Nhân vật

Thiết kế nhân vật theo hướng stylized đơn giản:

-   Tỷ lệ cơ thể hơi cách điệu nhưng vẫn đọc được tư thế thể thao.
-   Đầu, thân, tay và chân có khối rõ.
-   Khuôn mặt ít chi tiết.
-   Trang phục thể thao đơn sắc hoặc phối hai màu.
-   Không cần texture vải phức tạp.
-   Có thể phân biệt đội bằng màu áo.
-   Phụ kiện chỉ nên là tùy chọn, không làm ảnh hưởng khả năng quan sát.

Nên dùng một bộ rig dùng chung cho nhiều avatar để tiết kiệm công sức
sản xuất.

## 7.4. Sân đấu

Sân cần đầy đủ thành phần nhưng không trang trí quá mức:

-   Mặt sân phẳng.
-   Đường biên và đường giữa.
-   Lưới và hai trụ lưới.
-   Khu vực phát bóng.
-   Bóng chuyền.
-   Bóng đổ dưới nhân vật và bóng.
-   Background đơn giản.

Không cần khán đài đông người, bảng quảng cáo, đèn sân khấu hoặc các vật
thể trang trí dày đặc trong phiên bản đầu.

## 7.5. Ánh sáng và vật liệu

-   Dùng một nguồn sáng chính rõ ràng.
-   Ánh sáng môi trường vừa đủ để không có vùng quá tối.
-   Bóng đổ mềm, không quá đậm.
-   Vật liệu sân hơi nhám.
-   Nhân vật dùng vật liệu ít phản xạ.
-   Bóng có độ sáng vừa phải, không phát sáng.
-   Tránh bloom, lens flare và phản xạ gương.

## 7.6. Camera

Camera cần ưu tiên khả năng đọc trận đấu:

-   Luôn nhìn thấy bóng trong phần lớn tình huống.
-   Thấy được vị trí nhân vật và lưới.
-   Không xoay camera đột ngột.
-   Không zoom quá sát khi bóng bay nhanh.
-   Có thể điều chỉnh khoảng cách camera.
-   Hạn chế rung camera; chỉ dùng rất nhẹ trong tình huống va chạm mạnh.

------------------------------------------------------------------------

# 8. Animation

## 8.1. Nguyên tắc

Animation nên rõ ràng, gọn và có trọng lượng. Không cần chuyển động phô
trương hoặc kéo dài.

Ưu tiên:

-   Tư thế chuẩn bị dễ nhận biết.
-   Chuyển động có anticipation và follow-through.
-   Tiếp xúc bóng đúng thời điểm.
-   Tiếp đất có phản ứng cơ thể.
-   Chuyển trạng thái mượt nhưng không làm chậm điều khiển.
-   Animation không được tự ý kéo nhân vật lệch khỏi vị trí gameplay.

## 8.2. Danh sách animation tối thiểu

  Nhóm        Animation cần có
  ----------- ---------------------------------------------
  Cơ bản      Idle, Walk, Run, Stop, Turn
  Di chuyển   Sprint, Strafe, Backpedal
  Nhảy        Jump Start, Airborne, Landing
  Đỡ bóng     Receive Ready, Bump, Recovery
  Chuyền      Set Preparation, Set, Follow Through
  Tấn công    Approach, Spike Preparation, Spike, Landing
  Phòng thủ   Block Preparation, Block, Landing
  Cứu bóng    Dive, Ground Contact, Get Up
  Phụ         Celebrate, Disappointed, Emote

## 8.3. Chuỗi animation nhảy

1.  **Anticipation:** Hạ trọng tâm, co gối.
2.  **Takeoff:** Duỗi chân để bật lên.
3.  **Airborne:** Giữ tư thế trên không.
4.  **Peak:** Đạt độ cao tối đa.
5.  **Descent:** Hạ người xuống.
6.  **Landing:** Chạm đất và hấp thụ lực.

## 8.4. Chuỗi animation đập bóng

1.  Approach -- Chạy lấy đà.
2.  Plant -- Đặt chân chuẩn bị bật.
3.  Takeoff -- Bật nhảy.
4.  Wind-up -- Đưa tay đánh ra sau.
5.  Contact -- Đánh bóng.
6.  Follow-through -- Tay tiếp tục theo đà.
7.  Landing -- Tiếp đất.

Điểm tiếp xúc trong animation phải đồng bộ với thời điểm hệ thống vật lý
áp dụng lực lên bóng.

## 8.5. Animation Blend

Nên dùng Blend Tree hoặc hệ thống tương đương để trộn:

-   Idle ↔ Walk ↔ Run.
-   Run ↔ Sprint.
-   Di chuyển ngang ↔ di chuyển tiến/lùi.
-   Jump ↔ Airborne ↔ Landing.

Các kỹ thuật đặc biệt như Spike, Set, Block và Dive có thể dùng
animation riêng, nhưng cần có điều kiện kích hoạt và thời điểm kết thúc
rõ ràng.

## 8.6. Animation và gameplay

Không nên để animation quyết định hoàn toàn vị trí bóng. Nên tách:

-   **Gameplay logic:** Xác định hành động hợp lệ, vùng tiếp xúc và thời
    điểm đánh bóng.
-   **Animation:** Thể hiện hành động tương ứng.
-   **Physics:** Cập nhật vận tốc và quỹ đạo bóng.

Cách tách này giúp điều chỉnh animation mà không phá hỏng gameplay.

------------------------------------------------------------------------

# 9. Giao diện trong trận đấu

UI nên tối giản và chỉ hiển thị thông tin cần thiết.

## 9.1. Thành phần HUD

-   Điểm số hai đội.
-   Thời gian hoặc trạng thái set.
-   Tên đội hoặc màu đội.
-   Trạng thái lượt phát bóng.
-   Thông báo lỗi ngắn.
-   Hướng dẫn phím ở chế độ luyện tập.

## 9.2. Nguyên tắc UI

-   Không che bóng.
-   Không đặt bảng lớn giữa màn hình.
-   Font dễ đọc.
-   Màu sắc đồng bộ với sân và nhân vật.
-   Chỉ dùng hiệu ứng khi có thay đổi quan trọng như ghi điểm hoặc kết
    thúc set.

------------------------------------------------------------------------

# 10. Âm thanh và phản hồi

Âm thanh nên hỗ trợ cảm giác tiếp xúc và nhịp trận đấu:

-   Tiếng bóng chạm tay.
-   Tiếng bóng chạm sân.
-   Tiếng bóng chạm lưới.
-   Tiếng bước chân.
-   Tiếng bật nhảy và tiếp đất.
-   Âm thanh còi khi bắt đầu hoặc kết thúc lượt.
-   Âm thanh ghi điểm.

Không cần nhạc nền quá dày. Có thể dùng nhạc nền nhẹ ở menu và giảm hoặc
tắt trong trận đấu.

------------------------------------------------------------------------

# 11. Chế độ chơi đề xuất

## 11.1. Training

-   Luyện di chuyển.
-   Luyện đỡ bóng.
-   Luyện chuyền.
-   Luyện phát bóng.
-   Luyện đập bóng.
-   Luyện chắn và cứu bóng.

Training nên có mục tiêu ngắn, ví dụ đưa bóng vào một vùng được đánh dấu
hoặc đỡ thành công một số lần liên tiếp.

## 11.2. Quick Match

-   Vào trận nhanh.
-   Chọn số người chơi.
-   Chọn đội.
-   Chơi với bot hoặc người chơi khác tùy khả năng triển khai.

## 11.3. Custom Match

-   Tạo phòng riêng.
-   Chọn số người mỗi đội.
-   Chọn số điểm mỗi set.
-   Chọn số set.
-   Bật hoặc tắt một số luật phụ.

## 11.4. Offline với bot

Bot cần có các hành vi cơ bản:

-   Di chuyển đến điểm rơi dự đoán.
-   Đỡ bóng.
-   Chuyền bóng cho đồng đội.
-   Tấn công khi có cơ hội.
-   Chắn bóng khi đối thủ chuẩn bị đập.

Ở phiên bản đầu, bot chỉ cần phối hợp ổn định, không cần chiến thuật quá
phức tạp.

------------------------------------------------------------------------

# 12. Phạm vi phát triển phiên bản đầu (MVP)

Không nên làm ngay tất cả chế độ và tính năng. Phiên bản đầu nên tập
trung chứng minh cảm giác chơi.

## 12.1. Bắt buộc

-   Một sân bóng.
-   Một quả bóng có vật lý ổn định.
-   Hai đội, mỗi đội 1--2 nhân vật.
-   Di chuyển bằng bàn phím.
-   Ngắm hướng bằng chuột.
-   Phát bóng.
-   Đỡ bóng.
-   Chuyền bóng.
-   Đập bóng.
-   Tính điểm và kết thúc lượt.
-   Animation cơ bản.
-   HUD điểm số.

## 12.2. Có thể làm sau

-   Chắn bóng nâng cao.
-   Dive và recovery hoàn chỉnh.
-   Nhiều kiểu phát bóng.
-   3v3 và 6v6.
-   Multiplayer trực tuyến.
-   Custom Lobby.
-   Tùy chỉnh nhân vật.
-   Nhiều sân đấu.
-   Replay.
-   Thành tựu và hệ thống tiến trình.

## 12.3. Không cần ưu tiên

-   Hiệu ứng phép thuật hoặc ánh sáng rực rỡ.
-   Trang phục quá nhiều chi tiết.
-   Khán đài đông người.
-   Hệ thống thời tiết phức tạp.
-   Vật lý vải và tóc nâng cao.
-   Hiệu ứng camera điện ảnh.
-   Hệ thống xếp hạng phức tạp trước khi gameplay cốt lõi ổn định.

------------------------------------------------------------------------

# 13. Tiêu chí kiểm thử gameplay

  Hạng mục      Tiêu chí đạt
  ------------- --------------------------------------------------------
  Di chuyển     Điều khiển phản hồi nhanh, không trượt quá mức
  Ngắm bóng     Người chơi dự đoán được hướng bóng
  Đỡ bóng       Có thể hiểu vì sao đỡ tốt hoặc kém
  Chuyền bóng   Có thể chủ động đưa bóng đến vị trí mong muốn
  Đập bóng      Thời điểm tiếp xúc khớp với hình ảnh
  Chắn bóng     Có thể đọc hướng tấn công và căn thời điểm
  Vật lý        Bóng không xuyên vật thể trong tình huống thông thường
  Camera        Bóng ít bị khuất khỏi tầm nhìn
  Animation     Không khóa điều khiển vô lý
  Đồ họa        Bóng, nhân vật và đường biên luôn dễ phân biệt

------------------------------------------------------------------------

# 14. Kết luận định hướng

Game nên tập trung vào ba giá trị:

1.  **Gameplay có chiều sâu:** Người chơi phải di chuyển, căn thời điểm
    và điều hướng bóng thay vì chỉ bấm nút tự động.
2.  **Đồ họa tối giản:** Nhân vật stylized 3D, sân đấu sạch, bảng màu
    hạn chế, ánh sáng mềm và ít hiệu ứng trang trí.
3.  **Animation rõ ràng:** Các động tác thể thao có trọng lượng, đúng
    thời điểm và đồng bộ với vật lý.

Thứ tự phát triển được khuyến nghị:

**Di chuyển → Vật lý bóng → Tiếp xúc bóng → Đỡ/chuyền/đập → Luật và tính
điểm → Animation → Camera và UI → Hoàn thiện đồ họa.**

Nguyên tắc cuối cùng: **Đừng làm game trông phức tạp hơn mức gameplay
cần. Hãy làm cho từng pha bóng dễ đọc, dễ hiểu và thỏa mãn khi thực hiện
thành công.**
