# Kế hoạch triển khai frontend

Ngày cập nhật: 20/11/2026. Trạng thái: người dùng đã duyệt và cho triển khai. Đã bootstrap FE, bộ UI chung và lớp dữ liệu; đã dựng mốc Customer theo bố cục A, 4 thẻ phòng/hàng trên desktop. Khu Admin hiện đã triển khai và được ghi trong tài liệu tiến độ. Web được phát hành riêng với backend. Trang chủ đã đổi theo mẫu Làng Lá HomeStay, màu rgb(0, 59, 149), tải thêm 4 phòng/lần và lịch tuần/tháng công khai. Đây là kế hoạch phạm vi; xem [tiến độ thực tế](IMPLEMENTATION_STATUS.md), [quy ước giao diện](../DESIGN.md) và [cài mới](../../../docs/SETUP.md) để chạy bản hiện tại.

## 1. Các quyết định đã chốt

- Framework: Next.js với App Router và TypeScript.
- Quản lý state: Redux, triển khai bằng Redux Toolkit và React Redux.
- Gọi API, cache và polling: RTK Query, thành phần có sẵn trong Redux Toolkit.
- Giao diện: Tailwind CSS + shadcn/ui; áp dụng skill UI/UX đã cài tại `apps/web/.agents/skills/ui-ux`.
- Phong cách theo người dùng chọn: khách sạn hiện đại, tông sáng, ảnh phòng lớn, **xanh dương là màu chủ đạo**; Admin gọn, ưu tiên thao tác và bảng dữ liệu.
- UI primitives như Button, Input, DatePicker, Select, Dialog và các form field phải được cấu hình dùng chung cho toàn FE; Customer và Admin dùng cùng một bộ.
- Màn hình nhiều vùng UI phải chia thành component theo trách nhiệm. Logic điều phối nằm trong custom hook; state dùng Context, Redux, RTK Query hoặc form theo phạm vi phù hợp, tránh dồn nhiều useState/useEffect và xử lý nghiệp vụ vào component.
- Chưa triển khai kiểm thử FE trong giai đoạn này. Không cài bộ test, không tạo thư mục unit/E2E và không thêm mốc viết test FE.
- Chỉ triển khai sau khi người dùng duyệt kế hoạch. Việc tạo tài liệu này không phải phê duyệt triển khai.

Kế hoạch này thay thế đề xuất trước về Vite, React Router, TanStack Query và bộ kiểm thử FE. Next.js phụ trách routing; RTK Query phụ trách dữ liệu API.

## 2. Phạm vi sản phẩm

Một ứng dụng web cho một khách sạn/homestay, với hai khu vực Customer và Admin, bám các màn UI-01 đến UI-08 của [SRS](../../../docs/requirements/SRS.md).

### Customer

1. Xem thông tin cơ sở, tìm phòng theo ngày nhận/trả và số khách.
2. Xem chi tiết phòng, ảnh, tiện nghi, giá và báo giá theo từng đêm.
3. Đăng ký, đăng nhập, đăng xuất và khôi phục phiên.
4. Tạo booking, chờ kết quả giữ phòng, xem deadline và các hành động được phép.
5. Xem QR, số tiền, mã chuyển khoản và tiến trình thanh toán.
6. Xem lịch sử đặt phòng, lý do thất bại, tiến độ hoàn tiền hoặc yêu cầu hỗ trợ.

### Admin

1. Sửa hồ sơ cơ sở duy nhất và bật/tắt nhận đặt phòng mới.
2. Quản lý phòng, trạng thái hoạt động, tiện nghi và URL ảnh.
3. Quản lý giá cơ sở, giá ghi đè theo ngày và lịch reservation.
4. Xem Saga, timeline, receipt review và refund.
5. Thực hiện recovery, reconcile, refund hoặc retry theo quyền và trạng thái backend cho phép; nhập lý do và xác nhận thao tác.

Không mở rộng ngoài P0 sang nhiều cơ sở, giỏ nhiều phòng, chat, đánh giá, upload ảnh, hủy booking đã xác nhận hoặc thanh toán production. Không thêm màn doanh thu/tổng hợp đặt phòng toàn hệ thống khi API chưa cung cấp dữ liệu tương ứng.

## 3. Công nghệ và trách nhiệm

| Thành phần | Công nghệ | Trách nhiệm |
| --- | --- | --- |
| Framework | Next.js App Router + React + TypeScript | Route, layout, metadata, render và build ứng dụng |
| Store | Redux Toolkit + React Redux | Session và state giao diện cần chia sẻ |
| Dữ liệu API | RTK Query | Query/mutation, cache, invalidation, loading/error và polling |
| UI | Tailwind CSS + shadcn/ui | Component dùng chung, form, dialog, bảng và responsive |
| Form | React Hook Form + Zod | Giá trị form, validation và lỗi theo trường |
| Kiểu API | openapi-typescript | Sinh kiểu TypeScript từ snapshot OpenAPI của FE |
| Icon | Lucide React | Một bộ icon thống nhất |
| Ngày và tiền | date-fns + Intl | Ngày lưu trú, thời điểm hiển thị và tiền VND |
| Quy chuẩn code | ESLint + Prettier + TypeScript strict | Phát hiện lỗi tĩnh và giữ định dạng nhất quán |

Redux Toolkit là cách triển khai Redux của dự án; không tự viết lại các action/reducer theo kiểu Redux cũ. Dependency chính dự kiến là `@reduxjs/toolkit` và `react-redux`; RTK Query nằm trong Toolkit. Không cần thêm một thư viện query hoặc HTTP client thứ hai cho cùng chức năng.

Các phiên bản cụ thể sẽ được đối chiếu tương thích khi bootstrap và khóa trong `apps/web/package-lock.json`. Dependency đã cài và khóa phiên bản trong bước bootstrap.

## 4. Kiến trúc Next.js và Redux

### Server Components và Client Components

- Server Components giữ layout, metadata và nội dung phù hợp với render phía server.
- Các khối dùng Redux, form, event handler, trình duyệt hoặc polling là Client Components.
- P0 ưu tiên RTK Query ở client cho dữ liệu nghiệp vụ thay đổi thường xuyên, đặc biệt session, availability, booking, payment và Admin. Không duy trì hai cache độc lập cho cùng dữ liệu bằng cả Next server fetch và RTK Query.
- Nội dung public có thể bổ sung render dữ liệu phía server khi có nhu cầu cụ thể; không đưa token hoặc dữ liệu tài khoản vào cache dùng chung.
- `page.tsx` và `layout.tsx` giữ routing/layout và chuyển dữ liệu đầu vào cho screen. Screen ghép các vùng UI; xử lý theo tính năng nằm trong `features`, logic điều phối nhiều feature nằm trong hook của screen.

### Store

- Tạo store qua hàm `makeStore`, gắn bằng một Client `StoreProvider`. Không tạo Redux store singleton ở module server, để dữ liệu của các request/người dùng không bị dùng chung.
- Server Components không đọc hoặc dispatch Redux store.
- `authSlice` giữ user, access token trong memory và trạng thái khôi phục phiên.
- RTK Query giữ dữ liệu API; không chép lại danh sách phòng/booking/payment sang các slice khác.
- Bộ lọc, trang hiện tại và khoảng ngày có thể chia sẻ bằng URL. State form thuộc React Hook Form; state đóng/mở cục bộ thuộc component.
- Ngày và tiền lưu trong state dưới dạng chuỗi theo API; không lưu `Date`, `BigInt`, function hoặc đối tượng trình duyệt vào Redux state.

### RTK Query

- Một `baseApi` cho một Gateway; endpoint được bổ sung tại feature bằng `injectEndpoints`.
- `base-query.ts` xử lý base URL, Bearer token, cookie, lỗi API và refresh token có kiểm soát.
- Endpoint chịu trách nhiệm tham số, kiểu request/response và tag cache. Component gọi hook của feature.
- Khi mutation thành công, invalidate đúng nhóm dữ liệu liên quan. Không tự cập nhật lạc quan các trạng thái tài chính hoặc xác nhận đặt phòng.
- Cache được reset khi logout hoặc đổi tài khoản; query của màn được bảo vệ chỉ chạy sau khi xác định session hợp lệ.

### Chọn nơi quản lý state và logic

| Loại dữ liệu hoặc logic | Nơi quản lý | Quy tắc |
| --- | --- | --- |
| Dữ liệu từ API | RTK Query | Dùng query/mutation và cache có sẵn; không tạo useState/useEffect để chép lại response |
| Session và state dùng xuyên nhiều route | Redux Toolkit slice + selector | Chỉ giữ dữ liệu thực sự dùng chung; không đưa mọi trạng thái mở/đóng vào global store |
| Bộ lọc, phân trang, khoảng ngày có thể chia sẻ | URL search params | URL là nguồn dữ liệu chính; hook chuẩn hóa và cập nhật URL |
| Giá trị, lỗi, dirty/submitting của form | React Hook Form + FormProvider/useFormContext | Không tạo một useState cho từng trường; tích hợp qua form field dùng chung |
| Điều phối query, mutation, countdown, retry, xử lý UI của một màn | Custom hook của screen/feature | Trả view model và handler có tên rõ; component chủ yếu render |
| State/actions dùng sâu trong một cây component | Context có provider theo screen/feature | Dùng khi truyền props nhiều tầng; provider đặt gần nơi dùng, hook truy cập có kiểu dữ liệu rõ |
| Nhiều state cục bộ liên quan và chuyển cùng nhau | useReducer trong custom hook | Biểu diễn các trạng thái hợp lệ, tránh nhiều boolean tạo tổ hợp mâu thuẫn |
| State nhỏ, độc lập, chỉ dùng trong một component | useState | Ví dụ hiện mật khẩu hoặc mở một popover; giữ tại component sở hữu |

Custom hook tái sử dụng logic; mỗi lần gọi hook vẫn có state riêng. Khi nhiều component cần cùng một state, dùng provider/Context hoặc Redux thay vì gọi lại hook stateful ở từng component.

Quy tắc viết component:

1. Một component có một trách nhiệm chính. Tách theo vùng chức năng như bộ lọc, danh sách, chi tiết giá, QR, trạng thái tài chính và thanh hành động.
2. Component hiển thị nhận dữ liệu/handler qua props hoặc context được giới hạn phạm vi; không tự chứa cả fetch, refresh token, mutation, timer và xử lý lỗi cho toàn màn.
3. Screen gọi hook điều phối một lần rồi ghép các component con. Không nhân nhiều timer hoặc request điều phối vì mỗi vùng tự gọi lại cùng hook stateful.
4. Giá trị suy ra từ query/props/state được tính trực tiếp hoặc bằng selector; chỉ dùng useMemo khi có lý do về chi phí tính toán/độ ổn định tham chiếu. Không giữ state trùng và đồng bộ bằng useEffect.
5. useEffect dành cho đồng bộ với hệ thống bên ngoài; timer/event/subscription có vòng đời và cleanup trong hook phù hợp. Data fetching thông thường dùng RTK Query.
6. Context không thay toàn bộ Redux hoặc RTK Query. Không chép cùng một dữ liệu vào Context và store; chia context theo trách nhiệm để giới hạn vùng render lại.
7. Không chuyển một component quá lớn thành một custom hook quá lớn. Hook điều phối kết hợp các hook nhỏ có mục đích rõ; tách khi bắt đầu làm nhiều việc không liên quan.
8. Không đặt giới hạn máy móc về số useState hoặc số dòng. Tiêu chí là một nguồn state, trách nhiệm rõ và component dễ đọc; không tách mỗi thẻ HTML thành một component chỉ để giảm số dòng.

## 5. Cấu trúc thư mục dự kiến

```text
apps/web/
├── docs/
│   └── FRONTEND_PLAN.md
├── contracts/
│   └── gateway.openapi.json
├── public/
├── scripts/
│   └── generate-api-types.mjs
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── providers.tsx
│   │   ├── loading.tsx
│   │   ├── error.tsx
│   │   ├── not-found.tsx
│   │   ├── globals.css
│   │   ├── (public)/
│   │   │   ├── page.tsx
│   │   │   └── rooms/[roomId]/page.tsx
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── register/page.tsx
│   │   ├── (account)/
│   │   │   └── bookings/
│   │   │       ├── page.tsx
│   │   │       └── [bookingId]/page.tsx
│   │   └── admin/
│   │       ├── layout.tsx
│   │       ├── page.tsx
│   │       ├── property/page.tsx
│   │       ├── rooms/page.tsx
│   │       ├── pricing/page.tsx
│   │       ├── calendar/page.tsx
│   │       └── operations/
│   │           ├── sagas/page.tsx
│   │           ├── reviews/page.tsx
│   │           └── refunds/page.tsx
│   ├── store/
│   │   ├── index.ts
│   │   ├── hooks.ts
│   │   ├── store-provider.tsx
│   │   └── api/
│   │       ├── base-api.ts
│   │       └── base-query.ts
│   ├── screens/                    # Ghép UI và điều phối từng màn
│   │   ├── room-search/
│   │   ├── room-detail/
│   │   ├── booking-detail/
│   │   ├── booking-history/
│   │   ├── admin-catalog/
│   │   └── admin-operations/
│   ├── features/
│   │   ├── auth/
│   │   ├── catalog/
│   │   ├── bookings/
│   │   ├── payments/
│   │   ├── admin-catalog/
│   │   └── admin-operations/
│   ├── components/
│   │   ├── ui/                     # UI primitives cấu hình dùng chung
│   │   ├── form/                   # Field bindings dùng cùng React Hook Form
│   │   ├── layouts/
│   │   └── feedback/
│   ├── hooks/                      # Hook dùng chung, không gắn nghiệp vụ một màn
│   ├── styles/
│   │   └── tokens.css
│   ├── lib/
│   │   ├── config/
│   │   │   ├── ui.ts
│   │   │   └── date.ts
│   │   ├── format/
│   │   └── idempotency/
│   └── types/
│       └── api.generated.d.ts
├── .env.example
├── .env.local
├── .gitignore
├── .dockerignore
├── next.config.ts
├── tsconfig.json
├── Dockerfile
├── package.json
└── package-lock.json
```

Đây là cây thiết kế, chưa tạo các thư mục này. Khi triển khai chỉ tạo thư mục có file thực tế, không đặt `.gitkeep`. `.env.local` chứa cấu hình local và được Git bỏ qua.

Ví dụ một feature:

```text
features/bookings/
├── api/bookings-api.ts
├── components/booking-summary.tsx
├── components/booking-actions.tsx
├── hooks/use-booking-status.ts
├── lib/booking-status.ts
├── schemas/booking-form.ts
└── index.ts
```

Một screen ghép nhiều vùng UI có thể được tổ chức như sau:

```text
screens/booking-detail/
├── booking-detail-screen.tsx
├── components/
│   ├── booking-header.tsx
│   ├── stay-summary.tsx
│   ├── price-breakdown.tsx
│   ├── booking-actions.tsx
│   ├── payment-section.tsx
│   └── financial-status-section.tsx
├── hooks/
│   └── use-booking-detail-screen.ts
└── context/
    └── booking-detail-context.tsx   # Chỉ tạo khi cần chia sẻ state/actions trong cây
```

Luồng phụ thuộc: route → screen → feature → API/store và component dùng chung. Screen có thể kết hợp các feature qua public exports; feature không import ngược screen hoặc route. Các hook/query/API theo nghiệp vụ nằm trong feature; hook của screen điều phối chúng. Context ở screen chỉ chứa trạng thái/actions thuộc màn đó, không sao chép booking/payment đã có trong RTK Query.

Chỉ tạo slice nếu feature có state chia sẻ thực sự. `components/ui` và `components/form` không chứa nghiệp vụ booking/payment; shared hooks/lib không import ngược các màn hoặc feature. Không gom toàn bộ API vào một file lớn, không tạo lớp repository/use-case chỉ để đủ tầng ở FE.

## 6. API contract và tính độc lập

- FE chỉ gọi API công khai qua Gateway, không gọi trực tiếp service, database, RabbitMQ hoặc SePay API có credential.
- Snapshot OpenAPI nằm trong `apps/web/contracts/gateway.openapi.json`, được nhận từ artifact mà Gateway phát hành.
- `npm run api:generate` dự kiến sinh kiểu tại `src/types/api.generated.d.ts` từ snapshot local. FE build không import source NestJS, Prisma, TypeORM hoặc validator của backend.
- Request/query/mutation có type lấy từ snapshot. Zod form schema thuộc FE để hướng dẫn nhập liệu; backend vẫn quyết định validation và quyền cuối cùng.
- FE có manifest, lockfile, config, env, Dockerfile và các lệnh chạy riêng. Có thể chép riêng `apps/web` để cài/build; khi chạy chỉ cần Gateway truy cập được.

## 7. Cấu hình và kết nối

Biến dự kiến trong `.env.example`, sau đó chép thành `.env.local`:

```dotenv
API_GATEWAY_URL=http://localhost:18080
NEXT_PUBLIC_API_ORIGIN=
```

- `API_GATEWAY_URL` dùng phía Next server để cấu hình proxy tới Gateway.
- `NEXT_PUBLIC_API_ORIGIN` để trống là dùng cùng origin của website. Endpoint RTK Query giữ đường dẫn `/api/v1/...` theo OpenAPI.
- Local dự kiến web ở `http://localhost:3001`; request `/api/v1/:path*` được Next rewrites chuyển tới Gateway.
- Bảo toàn cookie, `Set-Cookie`, `Authorization`, `Origin`, correlation ID, idempotency key và If-Match qua proxy. Origin của web phải được cấu hình trong Identity/Gateway theo từng môi trường.
- Với rewrites lấy từ `next.config`, xác định đích Gateway khi build image; thay đổi env container sau build không được mặc định coi là đã đổi proxy. Nếu cần đổi đích khi chạy cùng một image ở nhiều môi trường, chốt phương án ingress/proxy lúc đóng gói.
- Trong Docker, đích là tên service trong network, không dùng `localhost` để gọi container khác.
- Không đặt DB URL, private key, service secret, token SePay hoặc CA database vào biến `NEXT_PUBLIC_*` hay bundle FE.

## 8. Session, trạng thái và thao tác nghiệp vụ

### Session

- Giữ access token trong memory của Redux; refresh cookie HttpOnly do backend cấp. Không persist token bằng localStorage hoặc Redux Persist.
- Khi mở lại trang, khôi phục session qua refresh cookie, rồi xác định user/role trước khi chạy query được bảo vệ.
- Một lần refresh đang chạy được dùng chung cho các request trong tab; request thử lại giữ nguyên body và idempotency key.
- Không refresh lặp vô hạn; lỗi đăng nhập không kích hoạt vòng refresh. Phân biệt chưa đăng nhập với tạm mất mạng.
- Admin layout và nút thao tác theo role, nhưng quyền dữ liệu vẫn do backend kiểm tra. Không dùng middleware Next để suy luận access token nằm trong memory.

### Booking và payment

- HTTP 202 chỉ có nghĩa đã nhận yêu cầu; chuyển tới booking detail và đọc trạng thái mới.
- Chỉ hiển thị xác nhận phòng khi backend trả CONFIRMED. Nút được phép dựa trên `allowedActions`.
- QR, mã, số tiền và deadline lấy từ backend. Nút “Tôi đã chuyển khoản” chỉ yêu cầu kiểm tra trạng thái.
- Poll khoảng 2 giây trong workflow đang xử lý, backoff 5–15 giây khi lỗi/tab ẩn. RTK Query cấu hình refetch khi quay lại tab hoặc nối lại mạng.
- Dừng polling liên tục khi workflow hiện tại kết thúc, nhưng tải lại khi mở lại booking để nhận các khoản thu đến muộn hoặc workflow hoàn tiền mới.
- Countdown chỉ là hiển thị; không tự xác nhận hết hạn, nhả phòng hoặc đóng payment thay backend.
- Tách trạng thái đặt phòng và tình trạng tài chính. Booking CONFIRMED có khoản thu thừa vẫn giữ xác nhận phòng; refund/review thể hiện riêng.

### Gửi lại và xung đột

- Khóa thao tác đang gửi trên UI; mỗi thao tác mới có một idempotency key.
- Khi timeout/mất mạng, trạng thái kết quả có thể chưa rõ. Thử lại cùng thao tác phải giữ key và payload cũ.
- Không tự retry mutation hàng loạt. Xử lý `REQUEST_IN_PROGRESS`, `Retry-After`, version conflict và lỗi upstream bằng thông báo/hành động phù hợp.
- Admin cập nhật catalog gửi If-Match. Dữ liệu cũ phải được tải lại khi xung đột phiên bản, không ghi đè im lặng.
- Chỉ lưu metadata cần khôi phục thao tác khi cần; không lưu token hoặc credential vào storage trình duyệt.

### Ngày và tiền

- Giữ ngày lưu trú dạng YYYY-MM-DD, khoảng ngày nửa mở; không chuyển tùy tiện qua UTC làm lệch ngày.
- Hiển thị thời điểm theo múi giờ cơ sở Asia/Ho_Chi_Minh.
- Giữ amount dưới dạng chuỗi theo API, định dạng VND khi hiển thị. Tổng báo giá cuối cùng lấy từ backend.

## 9. Thiết kế theo skill UI/UX

Skill được áp dụng cho brief, bố cục, token, component và các trạng thái giao diện. Phạm vi, công nghệ và yêu cầu chưa làm kiểm thử của người dùng được ưu tiên.

- Customer: danh sách phòng và chi tiết có ảnh lớn, bộ lọc ngày/số khách dễ thấy; thông tin giá, số đêm, sức chứa và hành động đặt phòng rõ ràng.
- Admin: hướng Clean, điều hướng dễ đọc, bảng dữ liệu làm trọng tâm, thao tác có nhãn cụ thể.
- Một bộ token dùng chung cho màu xanh dương chủ đạo, nền/chữ trung tính, font có tiếng Việt, spacing, radius, input, button, badge và dialog.
- Tông sáng; primary blue dự kiến `#2563eb`, nút chính chữ trắng, vùng nhấn dùng sắc xanh nhạt. Màu trạng thái có ý nghĩa và luôn đi kèm nhãn chữ; không tô mọi trạng thái thành xanh dương.
- Màu khai báo tập trung bằng semantic token như `--primary`, `--primary-hover`, `--primary-light`, `--ring`, `--background`, `--surface`, `--border`, `--success`, `--warning`, `--danger`. Không hard-code từng sắc xanh ở mỗi màn.
- Lịch reservation thể hiện phòng theo hàng, ngày theo cột, khoảng đặt theo số đêm; lấy dữ liệu từ API theo từng phòng/range, giới hạn số phòng hiển thị và số request đồng thời.
- Có loading, rỗng, lỗi, mất quyền, hết hạn và trạng thái chưa rõ kết quả; thông báo theo hành động người dùng, không bắt Customer hiểu Saga/broker.
- Danh sách phòng: 4 thẻ/hàng desktop, 2 trên tablet, 1 trên điện thoại theo lựa chọn của người dùng. Responsive cho điện thoại và desktop; nhãn trường, thao tác bàn phím, focus và tương phản được đưa vào yêu cầu thiết kế.
- Trước khi code UI: chốt brief và trình 2–3 phương án wireframe cho các màn đại diện; dựng theo phương án người dùng chọn. Thiết kế dùng dữ liệu phù hợp nghiệp vụ, không thêm Google login hoặc quên mật khẩu khi API hiện tại chưa hỗ trợ.

### Bộ UI dùng chung cho toàn FE

Các primitive được cấu hình một lần trong `src/components/ui`. shadcn/ui là nền tảng để tùy chỉnh và sở hữu component của dự án. Mọi screen/feature import từ bộ này thay vì tự viết lại nút, ô nhập hay datepicker với style riêng.

| Nhóm component | Cấu hình và hành vi dùng chung |
| --- | --- |
| Button/IconButton | Variant, size, icon, loading, disabled, nhãn và cách thể hiện hành động nguy hiểm |
| Input/Textarea | Chiều cao, padding, border, focus, disabled, read-only và trạng thái invalid |
| Select/Checkbox/RadioGroup/Switch | Style control, cách chọn, trạng thái disabled, focus và nhãn truy cập |
| DatePicker/DateRangePicker | Tiếng Việt, cách hiển thị ngày, ngày bắt đầu tuần, bộ điều hướng, trạng thái chọn khoảng ngày và ràng buộc nhận qua props |
| FormField/TextField/SelectField/DateRangeField | Label, dấu bắt buộc, mô tả, lỗi, aria và binding với React Hook Form |
| Dialog/Sheet/ConfirmDialog | Kích thước theo variant, vị trí nút, close behavior, pending/error và câu xác nhận thao tác |
| Table/Pagination | Cỡ hàng, trạng thái chọn/hover, vùng cuộn, loading/empty và controls phân trang |
| Badge/Card/Tooltip/Toast | Vai trò màu, typography, khoảng cách, hình dạng và cách thông báo nhất quán |
| EmptyState/ErrorState/LoadingState | Khuôn trạng thái rỗng/lỗi/đang tải và hành động tiếp theo |

Nguồn cấu hình:

- `styles/tokens.css`: màu và token thị giác; `app/globals.css` chỉ nhập token và thiết lập style nền/Tailwind.
- `lib/config/ui.ts`: các mặc định UI cần chia sẻ ở mức TypeScript, không khai báo lại bảng màu CSS.
- `lib/config/date.ts`: locale/ngày bắt đầu tuần/quy ước date-only và múi giờ hiển thị.
- Component primitive định nghĩa các variant/size và nhận prop có kiểu rõ. Màn hình dùng variant đã có; không tự ghi đè chiều cao, radius, focus và màu primary bằng class tùy ý.
- Component form dùng chung nối primitive với React Hook Form. Form tạo/sửa cùng một loại resource dùng cùng schema/form component, truyền dữ liệu ban đầu và handler tương ứng.
- Ánh xạ nhãn, ý nghĩa và màu của từng trạng thái nghiệp vụ nằm tại feature sở hữu, được dùng nhất quán giữa list/detail/dialog. Badge primitive chỉ nhận semantic variant.

DatePicker/DateRangePicker là controlled component: nhận value/onChange và min/max/disabled theo props. Component dùng chung không hard-code giới hạn lưu trú hay tự gọi API; feature truyền ràng buộc theo hợp đồng. Giá trị domain là chuỗi ngày YYYY-MM-DD; chuyển đổi sang kiểu của thư viện lịch nằm trong adapter dùng chung.

Chỉ tạo wrapper khi có quy ước chung cần tập trung. Không bọc component qua nhiều tầng không có chức năng. Thay đổi token hoặc primitive phải áp dụng đồng nhất cho cả Customer và Admin.

## 10. Thứ tự triển khai

| Mốc | Công việc | Kết quả bàn giao |
| --- | --- | --- |
| 1 | Duyệt kế hoạch, brief, wireframe và hợp đồng UI dùng chung | Bố cục Customer/Admin, tone xanh dương và quy ước primitive được thống nhất |
| 2 | Bootstrap Next.js/Redux, dựng bộ UI dùng chung, form bindings và API types | Token xanh dương, Button/Input/DatePicker và các primitive cần thiết dùng thống nhất trước khi ráp màn |
| 3 | Session và tài khoản | Đăng ký/login/logout, khôi phục phiên, phân vai và quay lại luồng đặt phòng |
| 4 | Danh mục Customer, chia screen thành các vùng component và hook | Tìm phòng, chi tiết, ảnh và báo giá theo API; không dồn logic vào một component |
| 5 | Booking/payment/history | Giữ phòng, QR, polling, hủy hợp lệ, trạng thái refund và lịch sử |
| 6 | Admin danh mục | Hồ sơ cơ sở, room, pricing và calendar theo API hiện có |
| 7 | Admin operations | Saga/timeline, review, reconcile, refund và recovery có lý do |
| 8 | Hoàn thiện và đóng gói | Responsive, xử lý trạng thái UI, Docker và hướng dẫn chạy |

Mỗi mốc hoàn thành sẽ được commit riêng. Giai đoạn hiện tại chưa có mốc kiểm thử FE và chưa tạo bộ unit/integration/E2E cho FE. Các lệnh lint/typecheck/build vẫn là điều kiện kỹ thuật khi bàn giao code, không phải bộ kiểm thử tự động.

## 11. Lệnh chạy và đóng gói dự kiến

Tất cả lệnh FE chạy trong `apps/web`:

```sh
npm ci
npm run api:generate
npm run dev
npm run lint
npm run typecheck
npm run build
npm run start
```

Đây là các lệnh dự kiến, chưa tồn tại cho tới khi bootstrap. Chưa thêm lệnh test.

Docker dùng build nhiều stage và Next.js standalone output, chạy bằng Node. Một image riêng cho web; Compose chung của hệ thống bổ sung service `web` với build context `./apps/web`. Không phục vụ bản Next có server bằng cấu hình static SPA fallback của Vite. Web container/proxy chỉ chuyển API tới Gateway, không sao chép nghiệp vụ backend.

## 12. Tiêu chí bàn giao chức năng

- Các màn Customer/Admin theo UI-01–08 có đường đi rõ và dùng API thật qua Gateway.
- Không dùng UI để tự xác nhận thanh toán hay bỏ qua quyền của backend.
- Session, cookie, retry cùng key, version conflict và polling được xử lý theo hợp đồng đã có.
- FE build độc lập; không phụ thuộc source hoặc dependency của backend/root.
- Customer/Admin dùng cùng bộ UI cấu hình tập trung; thay primary token cập nhật toàn bộ tone xanh dương, không có Button/Input/DatePicker tự dựng lệch chuẩn tại từng màn.
- Màn hình nhiều vùng UI được tách component theo trách nhiệm; logic nằm ở hook/API/store phù hợp. Không có state API bị sao chép sang useState/Context hoặc một component điều phối mọi việc.
- Context chỉ chia sẻ state/actions trong phạm vi cần thiết; Redux, RTK Query, form và URL có nguồn dữ liệu rõ, không đồng bộ nhiều bản sao.
- Tài liệu ghi rõ cách cấu hình, cập nhật snapshot API, chạy local và Docker.
- Khi triển khai xong, người dùng xem và nghiệm thu các luồng thực tế; chưa coi tài liệu này là bằng chứng FE đã hoàn thành hoặc đã kiểm thử.

## 13. Nguồn tham chiếu

- [SRS UI-01–08 và FR-UI](../../../docs/requirements/SRS.md).
- [HTTP contract](../../../docs/contracts/HTTP_API.md) và [Gateway OpenAPI](../../api-gateway/docs/openapi.json).
- [Skill UI/UX local](../.agents/skills/ui-ux/SKILL.md). Skill là công cụ thiết kế local, không phải dependency build và được Git bỏ qua.
- [Redux Toolkit với Next.js](https://redux.js.org/usage/nextjs): store theo request, ranh giới Server/Client Components.
- [RTK Query](https://redux.js.org/toolkit/rtk-query/overview): query/mutation và cache nằm trong Redux Toolkit.
- [Next.js Server và Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components).
- [Next.js rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites).
