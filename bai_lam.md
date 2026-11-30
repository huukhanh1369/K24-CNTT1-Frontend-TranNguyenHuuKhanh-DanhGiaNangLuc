# BÀI LÀM – ĐÁNH GIÁ NĂNG LỰC FRONTEND (K24)

- **Mã đề:** 02
- **Họ tên:*TranNguyenHuuKhanh*
- **Lớp:** K24-CNTT1
- **Link repository:** https://github.com/huukhanh1369/K24-CNTT1-Frontend-TranNguyenHuuKhanh-DanhGiaNangLuc
- **Hệ điều hành (Windows/macOS):** WINDOW
- **Mã commit P2 đã nộp trước phút 90 (gõ `git log --oneline -1`):**
- **Phiên bản Node.js (gõ `node -v`):** v22.22.2

## 4.1. Giao diện danh sách sản phẩm

> Pha 1 – mức AI-0 (không dùng AI).

> Chấm trực tiếp trên mã nguồn thư mục booknest_admin. Đánh dấu `[x]` vào các mục đã làm để tự kiểm tra.

- [X] 4.1.1. Bố cục trang
- [X] 4.1.2. Bảng sản phẩm
- [X] 4.1.3. Định dạng dữ liệu
- [X] 4.1.4. Hiển thị trên điện thoại

## 4.2. Thêm, sửa, xoá sản phẩm qua API

> Pha 1 – mức AI-0 (không dùng AI).

> Chấm trực tiếp trên mã nguồn thư mục booknest_admin.

- [X] 4.2.1. Tải danh sách
- [X] 4.2.2. Form thêm sản phẩm
- [X] 4.2.3. Gửi form
- [X] 4.2.4. Sửa sản phẩm
- [X] 4.2.5. Xoá sản phẩm

## 4.3. Tìm kiếm, lọc và phân trang

> Pha 2 – mức AI-2 (được dùng AI, ghi nhật ký ở Mục 4.3.5).

> Mục 4.3.1 đến 4.3.3 và ý c của Mục 4.3.4 chấm trực tiếp trên mã nguồn.

- [X] 4.3.1. Tìm kiếm và lọc
- [X] 4.3.2. Phân trang
- [X] 4.3.3. Đồng bộ URL

### 4.3.4. Phản biện mã do AI sinh

#### a) Thao tác làm danh sách hiển thị sai

Các bước thao tác:

```text
1. Chạy API chậm bằng lệnh npm run api:cham (các request GET /api/products có q bắt đầu bằng "tieu" bị trễ 2,5 giây; các request khác trễ 0,1 giây) và mở trang /products.
2. Gõ "tieu" vào ô tìm kiếm (search-input) và dừng khoảng 0,5 giây để request tìm "tieu" được gửi đi.
3. Trong lúc request "tieu" chưa trả về (trước 2,5 giây), xoá nhanh và gõ "truyen" vào ô tìm kiếm rồi chờ khoảng 3 giây.
```

Kết quả hiển thị:

```text
Khoảng 0,6 giây sau khi gõ "truyen", bảng hiện danh sách Truyện tranh (Truyện tranh Biển Xanh Pro, ...). Đến khoảng giây thứ 2,5, dù ô tìm kiếm vẫn giữ "truyen", bảng lại bị đổi sang danh sách Tiểu thuyết (Tiểu thuyết Hoa Sữa Pro, ...) của lần tìm "tieu" trước đó.
```

Kết quả đúng:

```text
Khi ô tìm kiếm đang là "truyen", bảng phải giữ nguyên 24 sản phẩm khớp từ khoá "truyen" (trang 1 bắt đầu từ Truyện tranh Biển Xanh Pro), không bị kết quả cũ của "tieu" ghi đè.
```

#### b) Vì sao hook hiển thị sai

Hook `useProductSearch_ai.js` không huỷ request cũ bằng `AbortController` và không kiểm tra response trả về có còn khớp với tham số hiện tại hay không. Khi request `q=tieu` (trễ 2,5 giây) trả về sau request `q=truyen` (trễ 0,1 giây), nó vẫn gọi `setData` và `setTotal` nên dữ liệu cũ đè lên dữ liệu mới.

#### c) Hook đã sửa

> Chấm trực tiếp trên file src/hooks/useProductSearch.js và trang danh sách.

### 4.3.5. Nhật ký dùng AI (giữ – sửa – loại bỏ)

> Ghi ít nhất 2 lần dùng AI có ảnh hưởng đến mã nộp. Không dùng AI trong Pha 2 thì xoá bảng và ghi "Không sử dụng AI trong Pha 2".

| Lần | Câu lệnh chính gửi cho AI | Đoạn mã hoặc ý AI đưa ra (file) | Quyết định (giữ/sửa/loại bỏ) | Lý do | Bằng chứng kiểm chứng (chạy thử gì, kết quả) |
|---|---|---|---|---|---|
| 1 | "Viết hook useProductSearch trong src/hooks/useProductSearch.js gọi /api/products theo q, category, status, page và dùng AbortController để huỷ request cũ khi tham số đổi." | Hook `useProductSearch(params)` tạo `AbortController` trong `useEffect`, truyền `signal`, gọi `controller.abort()` ở cleanup và bỏ qua lỗi `ERR_CANCELED` (`booknest_admin/src/hooks/useProductSearch.js`) | Sửa | Mã AI đưa ra chưa `trim()` từ khoá toàn khoảng trắng, chưa đặt `limit = 8` mặc định và chưa trả về `refetch`/`isLoaded` để tải lại sau khi xoá hoặc kẹp `page=999` đúng theo `total` mới | Chạy `npm run api:cham` cùng `npm run dev`, gõ `"tieu"` rồi đổi nhanh sang `"truyen"`: tab Network báo request `q=tieu` bị huỷ (`canceled`), danh sách giữ đúng 24 sản phẩm `"truyen"` |
| 2 | "Chỉ mình cách debounce 500ms cho ô tìm kiếm và đồng bộ q, category, status, page lên URL trong ProductListPage.jsx." | Đặt `setTimeout` 500 ms bên trong `useEffect` lắng nghe state `searchInput` (`booknest_admin/src/pages/ProductListPage.jsx`) | Loại bỏ | Khi mở thẳng URL hoặc bấm Back/Forward, `searchInput` đổi sẽ tự kích hoạt lại timer và đẩy trang về 1 | Bỏ `useEffect` timer, chuyển `debounceTimerRef` vào `handleSearchChange` và thêm `lastCommittedQRef` |
| 3 | "Sửa phần đồng bộ URL bằng useSearchParams trong ProductListPage.jsx để đổi bộ lọc lúc đang debounce không làm mất lọc, kèm CSS thanh lọc và phân trang." | Dùng `setSearchParams((prev) => buildNextParams(prev, ...))` dạng callback, thêm `useEffect` cập nhật `searchInput` theo `urlQ` (`booknest_admin/src/pages/ProductListPage.jsx`) và CSS `.filter-bar`, `.pagination-bar` (`booknest_admin/src/App.css`) | Giữ | Callback giữ được bộ lọc mới nhất khi debounce kết thúc; CSS dùng lại biến màu của trang và xếp dọc ở màn hình nhỏ | Mở `/products?q=truyen&category=comic&status=active&page=2` thấy đúng ô tìm kiếm, 2 ô lọc và `"2 / 3"`; gõ liền `"tieu"` chỉ gửi 1 request sau 500 ms; bấm Back/Forward quay lại đúng trang trước |

## Ghi chú (không tính điểm)

- Từ khoá chỉ có khoảng trắng (`q="   "` hoặc `/products?q=%20%20%20`): `trim()` giá trị trước khi gửi API và ghi lên URL. Nếu ô tìm kiếm chỉ có khoảng trắng khi từ khoá đang rỗng thì không gọi API; nếu mở URL có `q` toàn khoảng trắng thì xoá `q` bằng `replace: true`.
- Tham số `page` âm hoặc không phải số nguyên dương (`page=-3`, `page=0`, `page=abc`): `parsePositiveInt` chuyển về `1` trước khi gọi API và đổi URL thành `page=1` bằng `replace: true`.
- Tham số `page` vượt tổng số trang (`page=999`): sau khi tải xong `total` của truy vấn hiện tại (`isLoaded === true`), nếu `urlPage > totalPages` thì chuyển về trang cuối (`15 / 15` với 120 sản phẩm) bằng `replace: true`.
- Tham số `status` lạ trên URL: chỉ nhận `active` hoặc `inactive`; giá trị khác chuyển về rỗng (`Tất cả`) và cập nhật lại URL bằng `replace: true`.
