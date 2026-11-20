# Web frontend

Next.js App Router + TypeScript, Redux Toolkit, React Redux, RTK Query, Tailwind và Radix/shadcn. Giao diện tiếng Việt, tông xanh dương; Customer và Admin dùng chung bộ UI.

## Chạy local

Backend sandbox cần chạy trước tại Gateway cổng 18080: từ root dùng `node infra/docker/start-sandbox.mjs --https` và giữ terminal mở để nhận webhook. Cấu hình dev đã có thông tin SePay; không dùng bộ test nội bộ để demo QR. Xem [thanh toán sandbox](docs/SANDBOX_PAYMENT.md). Trong thư mục này:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Mở http://localhost:3001. Desktop hiển thị 4 thẻ phòng/hàng, tablet 2 và điện thoại 1. Danh sách ban đầu tải 4 phòng, mỗi lần bấm “Xem thêm” tải tiếp 4 phòng; tự ẩn khi hết. Môi trường dev hiện có 10 phòng (8 phòng được thêm ảnh theo yêu cầu); phòng thiếu ảnh vẫn có placeholder rõ nhãn. Trang /design-system xem Button, Input, Select, DateRangePicker, Dialog và trạng thái API thật. Customer đã có tìm phòng, chi tiết, đăng ký/đăng nhập, báo giá, giữ/hủy phòng, lịch sử và UI thanh toán nối API. Admin chưa triển khai trong mốc này.

API_GATEWAY_URL là địa chỉ Gateway phía Next server, mặc định http://127.0.0.1:18080. Để NEXT_PUBLIC_API_ORIGIN trống khi dùng proxy cùng origin /api/v1; trình duyệt không cần biết cổng backend. Identity và Gateway local phải cho phép CORS_ORIGINS chứa http://localhost:3001 và http://127.0.0.1:3001 để refresh/logout kiểm tra Origin. Không đưa secret backend vào biến NEXT_PUBLIC_.

## Cấu trúc

- src/app: routing, layout, metadata và error boundary.
- src/screens: ghép component của từng màn.
- src/features: auth, catalog, availability, bookings, payments; endpoint và model theo tính năng.
- src/store: store theo Provider, typed hooks và RTK Query base API.
- src/components/ui, components/form, components/feedback: bộ UI dùng chung.
- src/hooks, lib: logic tái sử dụng, định dạng, cấu hình ngày, lỗi API.
- src/styles/tokens.css: màu, typography và token thống nhất.
- contracts/gateway.openapi.json: snapshot riêng của web, không import source backend.

Access token ở memory, refresh cookie HttpOnly. Store riêng theo Provider; refresh request được điều phối qua mutex. Cache xóa khi đăng xuất/hết phiên hoặc đổi tài khoản. Retry intent dùng Idempotency-Key theo user + scope + hash payload, không lưu token hoặc nội dung form vào sessionStorage.

## Kiểm tra và cập nhật API

```powershell
npm run api:generate
npm run lint
npm run typecheck
npm run build
npm start
```

Để cập nhật schema, sao chép bản OpenAPI Gateway đã duyệt vào contracts/gateway.openapi.json rồi sinh lại kiểu. Chưa thêm bộ kiểm thử FE theo yêu cầu. Lint, TypeScript, build và kiểm tra UI bằng trình duyệt vẫn được thực hiện.

Trang chủ **Làng Lá HomeStay** dùng màu `rgb(0, 59, 149)`, hero, thư viện ảnh và lịch phòng tuần/tháng từ Inventory qua Gateway. Chỉnh tên/8 URL ảnh tại `src/lib/constants/homestay.ts`, màu tại `src/styles/tokens.css`. Xem [quy ước thiết kế](DESIGN.md).

Xem [kế hoạch](docs/FRONTEND_PLAN.md) và [tiến độ](docs/IMPLEMENTATION_STATUS.md). Skill trong .agents được ignore khỏi Git.
