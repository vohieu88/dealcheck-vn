# DealCheck VN — Kiểm tra deal lỗi giá Shopee

Công cụ web một trang, thuần HTML/CSS/JS, dành cho affiliate deal hunter: kiểm tra mức giảm thật của một deal Shopee dựa trên **giá thị trường do người dùng tự nhập**, rồi soạn bài đăng Facebook sạch link với link affiliate nằm riêng ở bình luận đầu tiên.

Không build. Không phụ thuộc. Không scrape. Mở `index.html` là chạy.

---

## Vấn đề

Các deal “lỗi giá” trên Shopee thường được đẩy lên bằng **giá gạch ngang bị thổi**. Một sản phẩm có thể ghi “giảm 42%” so với giá gạch 890.000đ, trong khi giá thị trường thật chỉ 470.000đ — nghĩa là người mua đang trả **đắt hơn 50.000đ**, chứ không hề được giảm.

Affiliate deal hunter cần một bước kiểm tra nhanh trước khi đăng bài:

1. Giá sale này có thật sự thấp hơn giá thị trường không?
2. Mức giảm thật là bao nhiêu phần trăm, tiết kiệm bao nhiêu tiền?
3. Giá tham chiếu có đáng tin không, và đã có nguồn ngoài Shopee chưa?
4. Nếu đáng đăng thì soạn bài Facebook thế nào để bài viết sạch link, còn link affiliate nằm ở bình luận đầu tiên?

DealCheck VN giải quyết đúng chuỗi việc đó.

---

## Tính năng

### 1. Form nhập deal

Các trường theo đúng thứ tự ưu tiên:

- Link Shopee / link affiliate của bạn
- Tên sản phẩm
- Giá sale hiện tại (VND)
- Giá gạch ngang Shopee (VND)
- Giá thị trường (VND)
- Lượt bán (không bắt buộc)
- Link nguồn giá thị trường (ngoài Shopee)

Giá được định dạng tự động với dấu chấm phân tách hàng nghìn khi nhập, ví dụ `1.690.000`. Link thiếu `https://` sẽ được tự động bổ sung khi rời ô nhập.

### 2. Verdict và toán kiểm tra giá

Công thức:

```text
Tiết kiệm thật    = Giá thị trường − Giá sale
Giảm thật (%)     = (Giá thị trường − Giá sale) ÷ Giá thị trường × 100
Giảm niêm yết (%) = (Giá gạch ngang − Giá sale) ÷ Giá gạch ngang × 100
```

| Verdict | Điều kiện |
|---|---|
| **Lỗi giá thật** | Giảm thật ≥ 40% |
| **Giảm thường** | Giảm thật từ 10% đến dưới 40% |
| **Không phải deal** | Giảm thật < 10%, hoặc giá sale cao hơn giá thị trường |

Kết quả hiển thị kèm:

- Badge verdict và lý do áp dụng ngưỡng
- Mức giảm thật (%) và số tiền tiết kiệm thật (âm nếu đang đắt hơn thị trường)
- Ba con số: giá đang bán, giá thị trường, tiết kiệm thật
- So sánh trực quan giữa “giảm theo giá gạch ngang” và “giảm thật theo giá thị trường”
- Trạng thái nguồn đối chiếu ngoài Shopee

Các ngưỡng được kiểm tra bằng phép so sánh nhân để tránh sai số dấu phẩy động. Nếu mức giảm chỉ hơn kém ngưỡng một chút (ví dụ 39,999% hoặc 9,999%), giao diện hiển thị thêm chữ số thập phân để không làm tròn thành `40,0%` hay `10,0%` gây mâu thuẫn với verdict.

### 3. Cảnh báo nguồn và giá tham chiếu

App tự động cảnh báo khi:

- **Thiếu link nguồn thị trường** — vẫn tính verdict nhưng nhắc người dùng chưa có nguồn đối chiếu.
- **Link nguồn không hợp lệ** — không phải URL `http://` hoặc `https://`.
- **Nguồn đang là Shopee** — nhận diện `shopee.vn`, `shopee.com`, `s.shopee.vn`, `shp.ee` và các tên miền Shopee khu vực.
- **Giá tham chiếu cao bất thường** — giá thị trường lớn hơn 3 lần giá sale (có thể bị thổi giá hoặc nhập sai đơn vị).
- **Giá tham chiếu thấp hơn 50% giá gạch ngang** — nghi ngờ giá gạch ngang bị thổi hoặc giá thị trường nhập sai.
- **Giá gạch ngang thấp hơn giá sale** — dữ liệu không nhất quán.

Cảnh báo không thay thế việc người dùng tự kiểm tra biến thể, cấu hình, phí ship và thời điểm niêm yết của nguồn.

### 4. Lịch sử kiểm tra

- Lưu trong `localStorage` trên chính trình duyệt của người dùng.
- Mỗi thẻ lịch sử hiển thị verdict, mức giảm thật, tiền tiết kiệm, giá sale, giá thị trường, nguồn, thời gian, số cảnh báo và trạng thái checklist xác minh.
- **Kiểm tra lại:** nạp deal vào form, cho phép sửa giá và lưu kết quả mới. Thẻ lịch sử ghi nhận số lần kiểm tra và dòng thay đổi, ví dụ `Lần trước: Giảm thường · 20,1% → nay: Lỗi giá thật · 43,5%`.
- **Xóa từng deal:** xóa ngay và có nút **Hoàn tác** trong toast.
- **Lọc theo verdict:** Tất cả / Lỗi giá thật / Giảm thường / Không phải deal.
- Nếu trình duyệt chặn `localStorage`, app vẫn chạy trong phiên hiện tại và hiển thị thông báo rõ.

### 5. Gợi ý giờ vàng và Facebook composer

- Gợi ý giờ đăng tính theo **giờ máy của người dùng**, tự cập nhật mỗi 30 giây:
  - Khung trưa: **11:30–13:00**
  - Khung tối: **20:00–22:30**
- Trạng thái: đang trong giờ vàng / sắp đến giờ vàng (trong vòng 45 phút) / chưa tới giờ vàng kèm khung gần nhất và thời gian còn lại.
- **Bài viết Facebook:** nội dung sạch link, không chứa URL hay tên miền. Nếu tên sản phẩm lỡ chứa URL, app tự loại bỏ trước khi soạn bài. Với deal “Không phải deal”, nội dung là bản cảnh báo để cân nhắc trước khi đăng.
- **Bình luận đầu tiên:** chứa link Shopee/affiliate đã nhập, tách riêng khỏi bài viết.
- Mỗi phần có nút sao chép riêng, phản hồi “Đã sao chép” và toast xác nhận.

### 6. Ba deal demo

Ngay lần mở đầu tiên, app nạp sẵn 3 deal demo vào lịch sử và mở sẵn Demo 1. Mọi deal demo đều được gắn nhãn **“Dữ liệu demo”** trong form, kết quả, bộ chọn nhanh và lịch sử.

> Giá và link trong deal demo chỉ là **dữ liệu minh họa** để thử công cụ, không phải báo giá trực tiếp hay giá đã được thu thập.

| Demo | Giá sale | Gạch ngang | Thị trường | Tiết kiệm thật | Giảm thật | Verdict |
|---|---:|---:|---:|---:|---:|---|
| 1 — Tai nghe Bluetooth chống ồn X1 Pro | 1.690.000đ | 2.490.000đ | 2.990.000đ | 1.300.000đ | 43,478…% → **43,5%** | **Lỗi giá thật** |
| 2 — Nồi chiên không dầu 5.5L nồi đơn | 1.190.000đ | 1.590.000đ | 1.490.000đ | 300.000đ | 20,134…% → **20,1%** | **Giảm thường** |
| 3 — Sạc dự phòng 20.000mAh sạc nhanh 22.5W | 520.000đ | 890.000đ | 470.000đ | −50.000đ | −10,638…% → **−10,6%** | **Không phải deal** |

Demo 3 cho thấy đúng cái bẫy của giá gạch ngang: Shopee gạch 890.000đ để trông như giảm 41,6%, nhưng so với giá thị trường 470.000đ thì người mua đang trả đắt hơn 50.000đ.

Nút **“Khôi phục 3 deal demo”** đưa ba deal demo về trạng thái ban đầu mà vẫn giữ các deal người dùng tự lưu.

### 7. Xuất / nhập lịch sử JSON

- **Xuất JSON:** nút **“Xuất JSON”** tải toàn bộ lịch sử thành file `dealcheck-vn-history-YYYY-MM-DD.json`. File gồm `app`, `version`, `exportedAt` và mảng `entries`; mỗi entry có đủ giá, nguồn, lượt bán, lịch sử kiểm tra lại, `checklist`, `readyToPost` và cờ `isDemo`.
- **Nhập JSON:** nút **“Nhập JSON”** đọc file `.json` cục bộ bằng File API (không upload lên mạng), chấp nhận cả object `{ "entries": [...] }` lẫn mảng entry thô.
- **Validate từng entry:** bắt buộc có tên sản phẩm, link Shopee/affiliate `http(s)` hợp lệ, `salePrice`, `strikePrice`, `marketPrice` là số dương; kiểm tra kiểu của `unitsSold`, `isDemo`, `checklist`, `readyToPost`, `checkCount`, `lastCheck`. Nếu một entry sai, toàn bộ file bị từ chối và thông báo lỗi chỉ rõ `deal #N` cùng tên trường sai.
- **Báo lỗi rõ ràng:** file rỗng, JSON lỗi cú pháp, sai cấu trúc gốc, phiên bản file mới hơn hoặc entry không hợp lệ đều hiển thị hộp lỗi màu đỏ ngay trên lịch sử, không làm thay đổi dữ liệu hiện có.
- **Merge không nhân đôi:** entry nhập vào được so khớp theo nội dung thực (sản phẩm, link, các mức giá, nguồn, lượt bán, checklist, cờ demo), không phụ thuộc `id`. Entry trùng bị bỏ qua kể cả khi khác `id`; nhập lại cùng một file nhiều lần không tạo thêm bản ghi. Nếu trùng `id` nhưng nội dung khác, entry mới được cấp `id` mới để không ghi đè dữ liệu cũ.
- **Giữ nhãn demo:** entry có `"isDemo": true` sau khi nhập vẫn mang nhãn **“Dữ liệu demo”** trên thẻ lịch sử.
- **An toàn dữ liệu:** `readyToPost: true` nhưng checklist chưa đủ 4 mục sẽ bị hạ về `false` khi nhập.

Ví dụ cấu trúc file xuất (rút gọn các trường thời gian và lịch sử kiểm tra lại):

```json
{
  "app": "DealCheck VN",
  "version": 1,
  "exportedAt": "2026-12-19T08:30:00.000Z",
  "entries": [
    {
      "id": "demo-1",
      "isDemo": true,
      "productName": "Tai nghe Bluetooth chống ồn X1 Pro",
      "shopeeUrl": "https://shopee.vn/...",
      "salePrice": 1690000,
      "strikePrice": 2490000,
      "marketPrice": 2990000,
      "marketSourceUrl": "https://www.thegioididong.com/...",
      "unitsSold": 128,
      "checklist": {
        "variantMatch": true,
        "shippingChecked": true,
        "voucherChecked": false,
        "sourceDateChecked": false
      },
      "readyToPost": false
    }
  ]
}
```

### 8. Checklist xác minh và trạng thái “Sẵn sàng đăng”

Trong phần **Soạn bài đăng Facebook** có checklist 4 mục cho từng deal:

1. **Biến thể / cấu hình khớp** — đúng dung lượng, màu, phiên bản so với nguồn giá.
2. **Đã kiểm tra phí ship** — đã xem phí giao hàng thực tế.
3. **Đã kiểm tra điều kiện voucher** — đã đọc điều kiện, hạn dùng và mức giảm tối đa.
4. **Đã kiểm tra ngày của nguồn giá** — ngày niêm yết của nguồn thị trường vẫn còn hiệu lực.

- **Lưu cùng lịch sử:** trạng thái 4 checkbox và cờ `readyToPost` được lưu trong từng entry của `localStorage`. Với deal đã có trong lịch sử, tích/bỏ tích được lưu ngay; với deal mới, checklist được lưu khi bấm lưu hoặc đánh dấu sẵn sàng.
- **Hiển thị trên thẻ lịch sử:** mỗi thẻ có khối “Xác minh checklist” dạng 2×2, tiến độ `x/4` và chip **“Sẵn sàng đăng”** khi deal đã được đánh dấu.
- **Khóa nút đánh dấu:** nút **“Đánh dấu sẵn sàng đăng”** bị vô hiệu hóa cho đến khi cả 4 mục được tích và deal có đủ giá sale + giá thị trường để tính verdict. Khi còn thiếu, giao diện liệt kê đúng tên các mục còn lại.
- **Không thể ready khi checklist chưa đủ:** bỏ tích bất kỳ mục nào sẽ tự động hạ `readyToPost` về `false` và gỡ chip “Sẵn sàng đăng”; dữ liệu nhập từ file cũng bị kiểm tra tương tự.
- **Deal mới:** bấm đánh dấu sẵn sàng sẽ tự lưu deal vào lịch sử nếu form hợp lệ; nếu form còn thiếu thông tin, app báo lỗi và đưa về đúng ô cần bổ sung.
- **Kiểm tra lại giá:** khi sửa giá của một deal đã đánh dấu và lưu cập nhật, trạng thái sẵn sàng được đặt lại để người dùng xác minh lại; nút chuyển thành **“Lưu & đánh dấu sẵn sàng”** cho phiên bản mới.
- Việc soạn và sao chép nội dung Facebook vẫn hoạt động như trước; **“Sẵn sàng đăng”** là bước xác nhận riêng trong composer, không thay thế cảnh báo verdict.

---

## Cách chạy

### Cách 1: mở trực tiếp (khuyến nghị)

Mở file `index.html` bằng Chrome, Edge, Firefox hoặc Safari. Không cần cài đặt, không cần build, không cần mạng.

### Cách 2: chạy server tĩnh (tùy chọn)

```bash
python -m http.server 8000
```

Sau đó mở `http://localhost:8000`.

### Chạy kiểm thử logic

Yêu cầu Node.js 18+ (không cần cài package):

```bash
node tests/verify.js
```

Bộ test kiểm tra:

- Toán verdict của 3 deal demo
- Biên ngưỡng 10% và 40%, trường hợp giá sale bằng/cao hơn giá thị trường
- Định dạng VND và phần trăm
- Cảnh báo thiếu nguồn, nguồn Shopee, link lỗi, giá tham chiếu bất thường
- Bài viết Facebook không chứa URL, bình luận đầu tiên chứa link affiliate
- Gợi ý giờ vàng theo các mốc thời gian
- Validate form và URL
- Checklist 4 mục, tiến độ `x/4`, danh sách mục còn thiếu và gating “Sẵn sàng đăng”
- Xuất JSON, roundtrip xuất → nhập, validate file/entry lỗi và thông báo lỗi theo `deal #N`
- Merge không nhân đôi theo nội dung, xử lý trùng `id`, giữ cờ `isDemo` và trạng thái checklist

---

## Quy tắc không scrape & không bịa giá

Đây là ràng buộc cốt lõi của sản phẩm:

1. **Không scrape Shopee.** App không gọi API, không tải iframe, không dùng proxy, không đọc HTML của Shopee hay bất kỳ trang thương mại điện tử nào.
2. **Không tự động đọc giá.** Không có `fetch`, `XMLHttpRequest`, WebSocket hay script bên thứ ba. Link nguồn chỉ được mở thủ công khi người dùng bấm vào.
3. **Không bịa giá.** Mọi giá sale, giá gạch ngang, giá thị trường và lượt bán đều do người dùng tự nhập. App chỉ thực hiện phép tính trên những con số đó.
4. **Không dùng giá gạch ngang làm giá thị trường.** Verdict luôn tính theo giá thị trường. Giá gạch ngang chỉ dùng để đối chiếu và cảnh báo.
5. **Nguồn thị trường phải ngoài Shopee.** Link nguồn thuộc Shopee hoặc `shp.ee` bị gắn cảnh báo. Việc có link ngoài Shopee chỉ xác nhận *hình thức nguồn*, không chứng minh nội dung niêm yết là đúng — người dùng vẫn cần tự đối chiếu biến thể và thời điểm.
6. **Dữ liệu demo được dán nhãn rõ ràng.** Ba deal demo là ví dụ minh họa cố định trong mã nguồn, không phải kết quả cào giá hay báo giá trực tiếp.

---

## Dữ liệu & quyền riêng tư

- Lịch sử được lưu cục bộ trong trình duyệt với khóa `dealcheck-vn:history:v1`.
- Cờ đã nạp demo: `dealcheck-vn:demo-seeded:v1`.
- Mỗi entry lưu thêm `checklist` (4 boolean) và `readyToPost`; entry cũ chưa có checklist sẽ mặc định 4 mục đều `false`.
- File JSON xuất ra được tạo hoàn toàn phía trình duyệt; file nhập vào được đọc cục bộ, không gửi lên máy chủ.
- Không có analytics, cookie theo dõi, tài khoản hay máy chủ.
- Xóa từng deal bằng nút thùng rác trên thẻ lịch sử; xóa toàn bộ bằng cách xóa dữ liệu trang trong trình duyệt.

---

## Cấu trúc dự án

```text
dealcheck-vn/
├── index.html        # Bố cục trang, semantic HTML, tiếng Việt
├── styles.css        # Giao diện responsive, không phụ thuộc ngoài
├── app.js            # Logic thuần + DOM + localStorage + composer + checklist + JSON
├── tests/
│   └── verify.js     # 60 kiểm tra logic bằng Node.js
└── README.md
```

Toàn bộ biểu tượng là SVG nội tuyến. Không dùng font ngoài, ảnh ngoài hay thư viện JavaScript.

---

## Kiểm thử đã thực hiện

- `node tests/verify.js`: **60/60 kiểm tra PASS**.
- Mở `index.html` trực tiếp bằng Chrome headless (giao diện desktop 1440px và mobile 390px):
  - Không có lỗi console, exception hay log lỗi.
  - Không có request mạng ngoài; không tràn ngang trên mobile 390px (`scrollWidth = 390`).
  - Đã thao tác thử: chuyển 3 demo, tạo deal mới, cảnh báo nguồn/giá, lưu lịch sử, kiểm tra lại và cập nhật giá, xóa + hoàn tác, khôi phục demo, lọc verdict, validate form, tải lại trang và kiểm tra `localStorage`.
  - Checklist: tích 3/4 vẫn khóa nút và chỉ đúng mục còn thiếu; đủ 4/4 mới đánh dấu được; bỏ tích tự gỡ “Sẵn sàng đăng”; trạng thái và chip trên thẻ lịch sử tồn tại sau khi tải lại trang.
  - JSON: tải file xuất thật qua trình duyệt, kiểm tra tên file và nội dung; nhập lại file xuất không thêm duplicate; nhập file lỗi cú pháp/file có entry sai hiển thị lỗi rõ ràng; nhập entry demo mới giữ nhãn “Dữ liệu demo”; nhập cùng file lần hai không nhân đôi.

---

## Roadmap

- [ ] Tách riêng trường “Link sản phẩm” và “Link affiliate” để linh hoạt hơn khi đối chiếu.
- [ ] Lưu chuỗi biến động giá qua nhiều lần kiểm tra lại và vẽ sparkline nhỏ trên thẻ lịch sử.
- [x] Checklist xác minh nhanh: biến thể / cấu hình, phí ship, điều kiện voucher, ngày nguồn giá.
- [x] Xuất/nhập lịch sử dạng JSON để sao lưu hoặc chuyển máy, có validate và chống nhân đôi.
- [ ] Tùy chỉnh mục checklist và lưu mẫu checklist theo ngành hàng.
- [ ] Nhắc xác minh lại tự động khi nguồn giá quá cũ hoặc giá sale thay đổi.
- [ ] Màn hình xem trước xung đột khi nhập file (giữ bản hiện tại hay dùng bản nhập).
- [ ] Tùy chỉnh ngưỡng verdict và khung giờ vàng theo thói quen từng người.
- [ ] Thêm mẫu giọng văn bài đăng (review thật, cảnh báo, deal nhanh) nhưng vẫn giữ nguyên tắc bài viết sạch link.
- [ ] PWA/offline để cài lên màn hình chính.
- [ ] Bổ sung bộ kiểm thử E2E tự động trong CI.

**Không nằm trong roadmap:** tự động đọc giá Shopee, proxy scrape, API không chính thức, hoặc sinh giá thị trường giả.

---

## Built with Fireworks Nexus

DealCheck VN được xây dựng với **Fireworks Nexus** theo hướng ứng dụng web tĩnh tối giản: một trang HTML duy nhất, CSS thuần, JavaScript thuần, không bước build và không phụ thuộc runtime. Toàn bộ luồng từ kiểm tra verdict, cảnh báo nguồn, lịch sử `localStorage`, gợi ý giờ vàng đến soạn bài Facebook đều chạy hoàn toàn phía trình duyệt.

Thiết kế và triển khai tuân thủ nguyên tắc: **không scrape, không đọc giá tự động, không bịa giá**.
