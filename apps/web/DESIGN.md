# Làng Lá HomeStay — quy ước giao diện

Người dùng chọn bố cục theo ảnh tham khảo và màu xanh rgb(0, 59, 149) (#003B95). Giao diện sáng, phẳng, ảnh lớn; footer tối. Chưa triển khai dark mode. Nội dung phục vụ khách du lịch, gia đình và bạn bè, lưu trú theo đêm.

## Thương hiệu và tài nguyên

- Tên, giới thiệu và 8 URL ảnh: src/lib/constants/homestay.ts; dùng chung hero và thư viện. Ảnh thẻ phòng lấy từ dữ liệu riêng từng phòng của Inventory, không gán nhầm ảnh thay cho phòng chưa có ảnh.
- Màu, font Inter và token: src/styles/tokens.css. Wordmark chữ serif nghiêng và biểu tượng lá dùng component SiteBrand chung.
- Không tạo số điện thoại, email hoặc chi nhánh giả. Tên/giới thiệu cơ sở đã cập nhật trên DB dev của máy demo, chưa phải seed cho checkout mới; thành phố lấy từ Property API.

## Bố cục

Header → hero lớn có nút đặt phòng và xem ảnh → thông tin cơ sở → tìm/danh sách phòng → lịch tuần/tháng → tiện ích → thư viện ảnh → hướng dẫn đặt phòng → footer một cơ sở. Desktop 4 phòng/hàng, tablet 2, điện thoại 1. Danh sách ban đầu 4 phòng; nút chữ Xem thêm tải thêm 4 qua API, không thay thế thẻ cũ.

## Tổ chức code và trạng thái

HomeScreen ghép các section; logic đặt trong hook chuyên trách. Dùng Redux Toolkit/RTK Query cho dữ liệu và infinite query, URL cho bộ lọc và lịch, reducer cho carousel/gallery; không gom logic vào component lớn. Button, Dialog, Select, DateRangePicker và SegmentedControl cấu hình tập trung.

Lịch theo đêm là bảng dữ liệu thật: tuần 7 ngày, tháng toàn bộ ngày. API thuộc Inventory và chỉ trả dữ liệu công khai; không hiển thị tên khách. Giữ kiến trúc từng service độc lập, FE chỉ gọi Gateway. Loading/lỗi/rỗng rõ ràng; lỗi lịch không được giả làm còn trống. Bảng tự cuộn đến hôm nay trong tháng hiện tại; cuộn ngang trong bảng ở màn hẹp, không cuộn ngang cả trang.

Ảnh được dùng làm design reference; bố cục số phòng được điều chỉnh theo yêu cầu 4 item và mô hình lưu trú theo đêm hiện có. Không thêm suite kiểm thử FE; kiểm tra lint, TypeScript, build và trình duyệt local.
