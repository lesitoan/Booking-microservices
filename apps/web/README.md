# React frontend

**Khung React/TypeScript dự kiến, chưa bootstrap Vite hoặc cài packages.** Một SPA cho Customer/Admin của một cơ sở duy nhất.

`src/app`: router/providers/session orchestration. `src/pages`: các màn hình UI-01–08. `src/features`: catalog, quote, booking, payment, administration, operations, auth theo tính năng. Admin quản lý hồ sơ cơ sở/phòng/giá/lịch; search Customer không có chọn cơ sở/thành phố. `src/shared`: API client, UI primitives, format tiền/ngày.

Frontend chỉ gọi Gateway, không DB/broker/internal API/SePay token. State server là thẩm quyền; countdown chỉ hiển thị. Không cho nút “Tôi đã chuyển khoản” tự set PAID. Access token trong memory, refresh cookie HttpOnly theo SRS.

Phiên bản thư viện UI/router/query phải được pin cùng implementation. Không thiết kế thêm multi-room/chat/review ngoài P0.

Tham chiếu: [FR-UI và UI-01–08](../../docs/requirements/SRS.md), [HTTP API](../../docs/contracts/HTTP_API.md).
