# Tiến độ FE — 20/11/2026

## Đã triển khai

- Backend dev sandbox chạy bằng Compose với cấu hình độc lập `apps/<service>/.env.dev`, Gateway cổng 18080; Next.js FE cổng 3001, proxy cùng origin /api/v1.
- Next.js độc lập với package-lock/env/snapshot OpenAPI riêng; TypeScript strict, Redux Toolkit và RTK Query.
- Store riêng theo Provider; token memory, refresh cookie HttpOnly/mutex; xóa cache khi hết phiên/đổi tài khoản/đăng xuất.
- Bộ UI dùng chung và token xanh dương: Button, Input/Textarea, Badge, Card, Select, DateRangePicker, Dialog, Pagination, TextField, loading/empty/error. Trang /design-system xem component thật.
- Bố cục A được triển khai theo lựa chọn “4 item nằm ngang”: 4 cột desktop, 2 tablet, 1 mobile. DB dev của máy demo hiện có 10 phòng (checkout mới vẫn chỉ có 2 phòng seed); 8 phòng mới dùng 8 URL ảnh do người dùng cung cấp. Hai phòng cũ chưa có ảnh vẫn dùng placeholder.
- Customer: tìm phòng theo URL ngày/số khách; chi tiết; đăng ký/đăng nhập/đăng xuất và session gate; báo giá từng đêm, hạn báo giá; tạo booking với Idempotency-Key; lịch sử/lọc/phân trang; chi tiết và polling trạng thái; hủy có xác nhận.
- Payment UI: bắt đầu thanh toán theo allowedActions; QR/thông tin từ Payment API; đóng hướng dẫn khi hết hạn; nút kiểm tra có cooldown 30 giây; hiển thị đối soát/hoàn tiền do API cung cấp. Chỉ backend xác nhận trạng thái.

## Đã kiểm chứng

- Lint, TypeScript, production build và proxy property thật qua Gateway.
- Kiểm tra trình duyệt local: Select, lịch, Dialog; desktop 4 cột, mobile 375px không tràn ngang.
- Luồng Customer thực tế: đăng ký tài khoản thử local → đăng nhập → báo giá → booking được giữ → hủy thành công → reload khôi phục phiên → lịch sử → đăng xuất. Booking thử đã hủy để giải phóng phòng. Không có lỗi page runtime trong lượt này. Kiểm tra responsive cuối đã sửa đường chia footer và cho header mobile xếp hai hàng có chủ đích. HTTP 401 của refresh khi trình duyệt chưa có cookie là trạng thái guest bình thường, không phải lỗi kết nối.
- Ngày 20/11: FE đã hiện QR sandbox thật từ Payment và kiểm tra mobile 375px không tràn ngang. Mô phỏng đúng số tiền/mã qua SePay, callback HTTPS trả 201, Payment RECEIVED/có allocation, Booking CONFIRMED, web tự hiển thị Đã xác nhận và ẩn QR. Không có page runtime error. CLI listen 0.1.9 trả 401 nên dùng HTTPS proxy chỉ mở webhook; request không khóa vẫn bị từ chối 401 và API khác qua tunnel trả 404. Các ca hoàn tiền của backend đã được kiểm chứng ngày 19/11 trong báo cáo API; không lặp lại toàn bộ ca hoàn trong mốc FE này.
- Không thêm bộ kiểm thử tự động hoặc dependency test vào FE theo yêu cầu.

## Phần còn lại của kế hoạch

- Admin hồ sơ, phòng/giá/lịch, Saga/review/refund.
- Docker FE và cập nhật Compose khi các màn chính đã sẵn sàng.

Mốc nền tảng: commit 94970d5. Wireframe tham khảo A/B/C ở http://localhost:3901 nằm ngoài source, chứa nội dung minh họa; ảnh Pexels trong wireframe không phải ảnh cơ sở.

## Chạy lại sandbox đúng môi trường

Từ root dùng `node infra/docker/start-sandbox.mjs --https`, giữ terminal mở; FE dùng `npm run dev` trong apps/web. Cấu hình/token sandbox cũ được tái sử dụng, không tạo lại tài khoản/token. Bộ test nội bộ dừng nhưng volume/dữ liệu giữ nguyên. Xem [hướng dẫn thanh toán sandbox](SANDBOX_PAYMENT.md).

## Trang chủ Làng Lá HomeStay — 20/11

- Theo ảnh tham khảo đã chọn: header trắng, hero ảnh lớn có điều khiển, danh sách phòng, lịch phòng, tiện ích, mosaic thư viện 8 ảnh và footer một cơ sở. Nội dung dành cho khách du lịch, không dùng mô hình hẹn hò hay thuê theo giờ.
- Màu chủ đạo rgb(0, 59, 149). Tên và 8 URL ảnh tập trung tại src/lib/constants/homestay.ts. Button/Dialog/SegmentedControl dùng chung; logic carousel, gallery, catalog và lịch nằm trong hook riêng.
- Danh sách dùng RTK Query infinite query với pageSize=4: 4 → 8 → 10, giữ các thẻ cũ khi tải tiếp, không trùng ID, ẩn Xem thêm khi hết. Đổi bộ lọc dùng cache riêng; lỗi tải trang tiếp theo vẫn giữ phòng đã tải và cho thử lại.
- API công khai GET /api/v1/availability-calendar thuộc Inventory, Gateway chỉ định tuyến. Query tối đa 42 đêm, phân trang tối đa 20 phòng; snapshot chỉ trả trạng thái theo đêm AVAILABLE/HELD/BOOKED, không có thông tin khách hoặc mã booking. Hết hạn giữ không tính là bận; ngày trả phòng không chiếm thêm đêm. Không truy vấn database của Booking.
- Lịch tuần/tháng có điều hướng, tải lại, polling 30 giây; trạng thái theo múi giờ cơ sở Asia/Ho_Chi_Minh. Ô còn trống dẫn đến chi tiết phòng với ngày nhận/trả tương ứng. Đây là snapshot để tham khảo; báo giá và giữ phòng vẫn do API xử lý.
- Kiểm tra thực tế: màu nút đúng RGB, 30 dòng tháng 11/7 dòng tuần, carousel và dialog ảnh hoạt động, menu mobile đóng khi chọn, 375px không tràn ngang, liên kết lịch đúng đêm. Lỗi mô phỏng trang 2 giữ nguyên 4 phòng, thử lại thành 8. Không thêm bộ kiểm thử FE vào source.
