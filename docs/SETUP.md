# Cài đặt và chạy từ checkout mới

Hướng dẫn dành cho người chưa có env, database hoặc tài khoản trên máy phát triển trước đó. Các lệnh chạy từ root repository, trừ khi ghi rõ `cd`. Ví dụ dùng PowerShell; lệnh Node/npm/Docker giống nhau trên macOS/Linux, còn sao chép file dùng `cp` thay `Copy-Item`.

## 1. Chuẩn bị

- Git, Node.js **24 trở lên** và npm. Backend Docker dùng image Node 24; kiểm tra `node --version`, `npm --version`.
- Docker Engine/Docker Desktop đang chạy, chế độ Linux containers và Docker Compose v2: `docker version`, `docker compose version`.
- Có mạng để Docker tải image/npm dependency. Cổng **3001** cho web và **18080** cho Gateway phải còn trống.
- Clone repository được chia sẻ rồi vào thư mục chứa `compose.yaml`. Không cần pnpm hoặc `npm install` ở root để chạy theo hướng dẫn này. Mỗi app cài dependency riêng; Docker tự `npm ci` khi build backend.

Không có file env chứa credential trong Git. Không lấy database/token của máy người khác để thay cho cấu hình local.

## 2. Sinh cấu hình local tự chứa

```sh
node infra/docker/prepare-env.mjs test
```

Lệnh tạo cấu hình local với credential ngẫu nhiên, không cần PostgreSQL/RabbitMQ ngoài máy:

| File sinh ra | Vai trò |
| --- | --- |
| `config/test/.env` | Topology Compose: project, profile `local`, cổng và đường dẫn env |
| `config/test/.env.identity`, `.env.inventory`, `.env.booking`, `.env.payment`, `.env.api-gateway` | Cấu hình riêng từng service; API và migration đọc cùng file của service đó |
| `config/test/.env.postgres`, `.env.rabbitmq`, `rabbitmq-definitions.json` | Khởi tạo database/role và quyền broker local |
| `config/empty-ca.crt` | File rỗng dự phòng để Compose có config mount hợp lệ; không phải CA dùng xác thực kết nối local |

Đây là profile **test adapter nội bộ**: chạy được web/auth/tìm phòng/quote/booking, nhưng không có QR SePay và không tự nhận chuyển khoản. Muốn demo QR và xác nhận tiền từ provider, làm thêm [hướng dẫn sandbox](../apps/web/docs/SANDBOX_PAYMENT.md). Không chạy bài tích hợp phá dữ liệu trên môi trường đang demo.

Trước khi khởi động, mở **cả** `config/test/.env.identity` và `config/test/.env.api-gateway`, đặt:

```dotenv
CORS_ORIGINS=http://localhost:18080,http://localhost:3001,http://127.0.0.1:3001
```

Generator hiện mặc định origin 5173 và cổng Gateway; nó chưa tự thêm 3001. Refresh/logout vẫn cần Origin hợp lệ dù FE proxy cùng origin. Giữ nguyên những origin khác nếu môi trường của bạn cần chúng. Lần chạy generator sau giữ cấu hình đã đặt trong từng service.

Không cần CA riêng cho PostgreSQL/RabbitMQ của profile local. `NODE_EXTRA_CA_CERTS` để trống. Chỉ điền CA khi kết nối hạ tầng TLS dùng chứng chỉ cần trust bổ sung.

## 3. Build và chạy backend

```sh
docker compose --env-file config/test/.env up -d --build --wait
docker compose --env-file config/test/.env ps -a
```

Compose chạy PostgreSQL, RabbitMQ, bốn migration job, bốn service nghiệp vụ, Gateway và Nginx edge. Migration job `Exited (0)` là bình thường; runtime cần healthy. Không cần chạy migration thủ công lần đầu khi dùng Compose.

Kiểm tra từ PowerShell:

```powershell
Invoke-RestMethod http://localhost:18080/health/ready
Invoke-RestMethod http://localhost:18080/api/v1/property
Invoke-RestMethod 'http://localhost:18080/api/v1/rooms?page=1&pageSize=4'
```

Trên macOS/Linux dùng `curl` với cùng URL. Readiness trả `status: UP`; property/rooms trả envelope `data`/`meta`. Schema API nằm ở `apps/api-gateway/docs/openapi.json`; đây là file OpenAPI, không có trang Swagger `/docs` được bật trong runtime hiện tại.

## 4. Cài và chạy web

Mở terminal thứ hai:

```powershell
cd apps/web
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Trên Bash: `test -f .env.local || cp .env.example .env.local`. Nội dung cần có:

```dotenv
API_GATEWAY_URL=http://127.0.0.1:18080
NEXT_PUBLIC_API_ORIGIN=
```

Mở **http://localhost:3001**. Next.js chuyển `/api/v1/*` đến Gateway. Nếu đổi cổng Gateway, sửa `API_GATEWAY_URL` và khởi động lại web; production cần build lại vì rewrite được cấu hình khi build. Không đặt secret backend vào biến `NEXT_PUBLIC_`.

Web chưa nằm trong Compose và chưa có Dockerfile FE. Để chạy bản production của web, dừng terminal dev trước, rồi trong `apps/web`:

```sh
npm run build
npm start
```

## 5. Tài khoản và dữ liệu ban đầu

- **Customer:** mở `/register`, tự đăng ký email/tên/mật khẩu, sau đó đăng nhập. Không có tài khoản Customer dùng chung được seed.
- **Admin:** backend đã có API quản trị; **giao diện Admin chưa triển khai**. Tạo Admin trong database local bằng CLI (từ root):

```sh
docker compose --env-file config/test/.env exec -T identity node dist/cli/create-admin.js admin@example.com "Quản trị local"
```

CLI in email và mật khẩu ngẫu nhiên một lần trong terminal. Lưu riêng, không commit/log chia sẻ. Email phải chưa tồn tại; lệnh không đổi role hoặc mật khẩu user đã có. Sau đó dùng `/auth/login` để lấy token gọi API Admin. Không thêm `role=ADMIN` vào form đăng ký Customer.

Migration Inventory tạo **2 phòng AN-101/AN-102**, chưa có ảnh, và hồ sơ seed “Nhà nghỉ An Nhiên”. Giao diện đã mang thương hiệu **Làng Lá HomeStay** tại `apps/web/src/lib/constants/homestay.ts`; 8 URL ảnh dùng chung cho hero/thư viện nằm tại đây. **8 phòng có ảnh và tên hồ sơ mới trên máy demo là cập nhật dữ liệu dev, chưa phải migration/seed tái tạo cho checkout mới.** Muốn database mới có cùng dữ liệu, dùng API Admin sửa hồ sơ, tạo phòng và `imageUrls` theo [HTTP contract](contracts/HTTP_API.md); không ghi trực tiếp sang database của service khác.

Danh sách tải 4 phòng/lần; seed chỉ có 2 nên không hiện “Xem thêm”. Khi tổng phòng lớn hơn 4, nút tải tiếp 4 và ẩn khi hết. Lịch tuần/tháng lấy trạng thái thật từ Inventory; database mới chưa có booking sẽ chưa có ô “Đã đặt”. Quote không giữ phòng; hold chỉ có sau khi Saga chấp nhận đặt và tự hết hạn theo backend.

## 6. Dừng, chạy lại và xem lỗi

```sh
docker compose --env-file config/test/.env logs --tail 100 inventory booking payment gateway
docker compose --env-file config/test/.env stop
docker compose --env-file config/test/.env up -d --wait
```

Dừng web bằng Ctrl+C trong terminal đã chạy nó. `docker compose ... down` xóa container/network của project, vẫn giữ named volume. **`down -v` xóa database/broker của project**; chỉ dùng khi chủ ý reset dữ liệu. Đừng xóa env rồi sinh credential mới trong khi vẫn dùng volume cũ: mật khẩu role/broker cũ không tự đổi theo file mới.

| Triệu chứng | Kiểm tra |
| --- | --- |
| Không kết nối Docker | Bật Docker Desktop/Engine, kiểm tra Linux containers và `docker version` |
| Cổng đã dùng | Không chạy dev/sandbox và local test cùng cổng 18080; dừng đúng project hoặc đổi `GATEWAY_PORT` và URL web |
| Backend không ready / migration lỗi | `ps -a`, log `<service>-migrate`; kiểm tra env, DB/broker và volume có dùng credential cũ không |
| Login được nhưng refresh/logout 403 | CORS_ORIGINS của Identity và Gateway cần đúng origin 3001; recreate container sau khi sửa env |
| HTTP 401 ở refresh khi chưa đăng nhập | Trạng thái guest bình thường; nếu đã đăng nhập vẫn lỗi, kiểm tra cookie/origin và đúng môi trường |
| Không hiện QR | Profile local `PAYMENT_ADAPTER=test` không tạo QR; `disabled` cũng không dùng cho demo thanh toán. Xem sandbox |
| Không thấy 10 phòng/ảnh như máy demo | Checkout mới có 2 phòng seed; xem mục dữ liệu ban đầu, không phải lỗi phân trang |
| Lỗi chứng chỉ với DB remote | Dùng đúng CA của máy chủ nếu cần; không tắt verify TLS để chạy |
| `dist/main.js` không tồn tại khi chạy service ngoài Docker | Chạy `npm ci`, `npm run build`, `npm run migrate:dev` trước `npm run dev` |

Sau khi sửa env runtime đang chạy, dùng `docker compose --env-file config/test/.env up -d --force-recreate identity gateway` (hoặc đúng service vừa sửa). `restart` không nạp lại env từ file.

## 7. Phát triển và kiểm thử

[Development](DEVELOPMENT.md) hướng dẫn env dev/remote, chạy service riêng, build/migration, scale và test. [README web](../apps/web/README.md) mô tả cấu trúc FE và các lệnh lint/typecheck/build. Các kết quả nghiệm thu được ghi theo ngày trong [báo cáo API](API_ACCEPTANCE_REPORT.md), không phải dữ liệu tự được seed khi clone.
