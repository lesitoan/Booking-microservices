# Thanh toán thử nghiệm trên web

## Cài mới trước khi dùng sandbox

Không có token, tài khoản, CLI hoặc env sandbox sẵn trong clone. [SETUP](../../../docs/SETUP.md) chạy backend/web local cơ bản không cần SePay; các bước sau chỉ cần khi muốn QR và giao dịch Test mode. Backend hiện chỉ tích hợp sandbox, chưa có chế độ Live.

### Hạ tầng và env dev

Từ root:

```sh
node infra/docker/prepare-env.mjs test
node infra/docker/prepare-env.mjs dev
```

Tạo test env để startup có thể dừng đúng project test khi chuyển môi trường; không cần chạy stack test nếu chỉ demo sandbox. Generator dev tạo key/secret nhưng để trống DB/broker. Chuẩn bị PostgreSQL và RabbitMQ của môi trường dev (hoặc nhận thông tin truy cập được cấp), rồi điền từng `apps/<service>/.env.dev`:

- Identity/Inventory/Booking/Payment có **database và role riêng**, một `*_DATABASE_URL` cho API và migration. Role cần quyền DDL trong DB của nó. Không dùng một URL của Booking cho cả bốn service.
- Inventory/Booking/Payment cần `*_BROKER_URL` với user/vhost/quyền topology tương ứng; Identity/Gateway không cần broker. Xem [RabbitMQ](../../../infra/rabbitmq/README.md).
- `JWT_ISSUER` phải thống nhất; `BOOKING_SERVICE_SECRET` của Identity và Booking phải khớp (generator cài mới sinh cùng giá trị).
- Identity và Gateway cần CORS origin `http://localhost:3001,http://127.0.0.1:3001`; giữ cả origin Gateway đã dùng.
- Nếu DB/broker dùng TLS cần CA riêng, đặt `NODE_EXTRA_CA_CERTS` cho lệnh host và `REMOTE_CA_FILE` tại `config/dev/.env` để Compose mount. CA từ hạ tầng của bạn; không dùng CA/mật khẩu của máy demo.

`config/dev/.env` chỉ cấu hình topology. Hạ tầng remote không được Compose tự tạo với profile dev. Thông tin ngân hàng/token ở bảng cấu hình bên dưới thuộc riêng Payment.

### CLI và tài khoản Test mode

Máy phát triển cũ có công cụ tại `tools/sepay-spike`, nhưng thư mục này bị ignore. Trên máy mới có thể cài riêng gói chính thức mà không thêm dependency vào backend/web:

```powershell
npm install --prefix tools/sepay-spike --no-save sepay-cli
node tools/sepay-spike/node_modules/sepay-cli/bin/sepay.js version
$env:SEPAY_LANG='vi'
node tools/sepay-spike/node_modules/sepay-cli/bin/sepay.js login
```

Trên Bash dùng `SEPAY_LANG=vi node tools/sepay-spike/node_modules/sepay-cli/bin/sepay.js login`. Xem [cách cài CLI chính thức](https://developer.sepay.vn/vi/agents/cli/cai-dat). Nếu dùng binary cài ngoài, đặt `SEPAY_CLI` thành đường dẫn executable thật (`sepay.exe` trên Windows), không phải npm `.cmd`/PowerShell shim. Startup ưu tiên wrapper local ở đường dẫn trên nếu đã tồn tại.

Người cấu hình đăng nhập `my.sepay.vn`, bật **Test mode**, chọn/tạo tài khoản thử, cấu hình mã **BK + 8 chữ số**, tạo API token sandbox, rồi điền các biến Payment bên dưới. `SEPAY_BANK_ACCOUNT_ID` là UUID tài khoản Test mode đang dùng (khác số tài khoản), cần cho runner tự chọn webhook. CLI chỉ hỗ trợ setup/forwarding; token để Payment gọi API vẫn cấu hình riêng.

Cần đúng **một webhook active** của tài khoản này, xác thực **API Key**, bật **Dùng để xác thực thanh toán**, nhận **tiền vào** và nhận số tài khoản chính phù hợp. Có thể tạo webhook chỉ listen trong sandbox: chạy lệnh tương tác sau trong terminal cá nhân, chọn đúng tài khoản và nhập khóa trùng `SEPAY_WEBHOOK_KEY` khi được hỏi; không dán khóa lên chat:

```sh
node tools/sepay-spike/node_modules/sepay-cli/bin/sepay.js webhook create --env sandbox --listen-only --event-type in --auth-type apikey --verify-payment
```

Xem `webhook create --help` nếu phiên bản cài đặt khác. Nếu đã có webhook đúng tài khoản, dùng lại thay vì tạo thêm. Không dùng webhook không xác thực cho luồng xác nhận booking.

Build các image trước khi dùng startup, vì script có bước kiểm tra Payment bằng container **trước** khi chạy `up`:

```sh
docker compose --env-file config/dev/.env build
```

## Chạy lại khi đã cấu hình

Ưu tiên đường CLI forward không cần tunnel theo [tài liệu nhận webhook local](https://developer.sepay.vn/vi/agents/cli/webhook-listen). Với webhook listen-only hợp lệ:

```sh
node infra/docker/start-sandbox.mjs --check
node infra/docker/start-sandbox.mjs
```

Script kiểm tra Payment phải là sandbox, đối chiếu tài khoản/webhook bằng CLI, dừng project `config/test` và chạy project `config/dev` ở Gateway `http://localhost:18080`. Không xóa volume/dữ liệu test. Giữ terminal mở. Script hiện không build image hoặc tự chuẩn bị env.

Nếu CLI không forward được (phiên kiểm tra ngày 20/11 dùng CLI 0.1.9 gặp 401), runner HTTPS là phương án đã kiểm chứng trên máy demo. Cần cài [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) trên máy của bạn, có trong PATH hoặc đặt `CLOUDFLARED` bằng đường dẫn binary:

```sh
node infra/docker/start-sandbox.mjs --check --https
node infra/docker/start-sandbox.mjs --https
```

Runner HTTPS mở proxy local cổng 3334 (đổi bằng `SANDBOX_PROXY_PORT`), chỉ cho POST `/webhooks/sepay`, và cập nhật **URL/khóa của webhook sandbox đang có** sang địa chỉ HTTPS tạm. Nó không tạo tài khoản/webhook, không đổi webhook Live, không bỏ xác thực. `--check --https` chỉ đối chiếu cấu hình, chưa thử mở tunnel. Nếu CLI yêu cầu xác nhận khi cập nhật webhook, đọc thay đổi và thực hiện xác nhận trong terminal; không coi backend đã nhận callback khi runner chưa báo ready.

Muốn chỉ chạy Docker: `node infra/docker/start-sandbox.mjs --backend-only`; phải mở đường callback riêng nếu muốn webhook. `GATEWAY_PORT` mặc định 18080; đổi bằng biến shell trước khi chạy và sửa URL FE tương ứng. Script không xóa volume nhưng **có dừng container của project test** để nhường cổng.

Chạy FE trong terminal khác sau `npm ci` và tạo `.env.local` theo [SETUP](../../../docs/SETUP.md):

```sh
cd apps/web
npm run dev
```

Web ở `http://localhost:3001`, proxy `/api/v1` đến Gateway 18080. Tài khoản/booking của test và dev là dữ liệu khác nhau. Không có tài khoản demo mặc định trong Git; đăng ký Customer ở đúng môi trường đang chạy. Nếu phiên cũ hết hiệu lực, đăng nhập lại.

## Cấu hình Payment

Các biến chỉ ở BE, không đưa lên `NEXT_PUBLIC_` hoặc commit secret:

| Biến                                 | Ý nghĩa                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| `PAYMENT_ADAPTER`                    | `sandbox` cho SePay Test mode; `test` chỉ giả lập nội bộ                             |
| `SEPAY_BANK_CODE`, `SEPAY_BANK_NAME` | Ngân hàng của tài khoản Test mode                                                    |
| `SEPAY_ACCOUNT_NUMBER`               | Tài khoản/VA sandbox, không dùng tài khoản Live                                      |
| `SEPAY_BANK_ACCOUNT_ID`              | UUID tài khoản từ danh sách SePay hiện tại; script startup dùng để chọn webhook đúng |
| `SEPAY_SANDBOX_API_TOKEN`            | Token API của Test mode cho đối soát/hoàn tiền                                       |
| `SEPAY_WEBHOOK_KEY`                  | Khóa API Key khớp webhook; thiếu/sai khóa bị từ chối                                 |

Các biến phải được người cài điền vào apps/payment/.env.dev; cấu hình của máy demo không đi kèm Git. Script không in hoặc yêu cầu dán token/khóa vào chat. Giữ nguyên database/broker/credential thuộc mỗi service. Chọn quy tắc mã `BK` + 8 chữ số; giữ các quy tắc cũ cần cho fixture. Webhook bật xác thực thanh toán, nhận tiền vào, tài khoản chính/VA phù hợp. Runner HTTPS cập nhật duy nhất URL/khóa của webhook đúng tài khoản trong Test mode; không đổi webhook Live. Không đăng ký localhost làm URL webhook công khai.

## Thử thanh toán

1. Đăng nhập Customer, lấy báo giá, giữ phòng rồi bấm **Bắt đầu thanh toán**.
2. Web hiển thị nhãn **SePay Sandbox**, QR, số tiền và mã `BK…` do Payment trả về. Dùng Test mode để mô phỏng; không chuyển tiền thật bằng ứng dụng ngân hàng.
3. Trên `my.sepay.vn`, bật **Test mode → Mô phỏng giao dịch**. Chọn đúng tài khoản mà web đang hiển thị, loại **Tiền vào**, nhập đúng số tiền và mã `BK…` còn hạn.
4. Gửi mô phỏng. Proxy HTTPS chuyển webhook nguyên body/header về BE; Payment xác thực/deduplicate và Booking tiếp tục Saga. Web tự cập nhật, chỉ báo đã xác nhận khi Booking trả `CONFIRMED`.
5. Nút **Kiểm tra thanh toán** yêu cầu đối soát, không tự đổi trạng thái đã trả tiền. Có cooldown 30 giây; thiếu callback có thể được bù bằng đối soát API.

Tạo booking mới khi chuyển từ `test` sang `sandbox`. Nếu báo giá hoặc hạn chuyển khoản hết, không dùng lại QR cũ. Khi ảnh QR lỗi mạng, dùng đúng thông tin bằng chữ trên web để mô phỏng; không tự nhập một số tiền khác.

## Kiểm tra webhook và hoàn tiền

Runner HTTPS phải báo `Sandbox webhook HTTPS ready`; một callback hợp lệ ghi HTTP 201. Nếu dùng `webhook listen` thì phải báo `Listening for sandbox events` và tài khoản được chuyển tiếp. Webhook 401 nghĩa là khóa không khớp; không bỏ kiểm tra xác thực để sửa. Có thể đối chiếu log sandbox và yêu cầu đối soát từ web.

Luồng hoàn tiền dành cho khoản thu không phân bổ được, đến muộn hoặc bù trừ theo backend. Không có nút Customer tự hoàn booking đã xác nhận trong P0. Có thể thử tiền đến muộn trên fixture test riêng, quan sát `REFUND_PENDING`/refund và kết quả sandbox. Refund thành công trên sandbox không chứng minh tài khoản Live có quyền hoàn.

## Tài liệu SePay

- [Mô phỏng giao dịch](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/mo-phong-giao-dich)
- [QR Test mode và mô phỏng quét](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/mo-phong-tao-ma-vietqr)
- [Nhận webhook local](https://developer.sepay.vn/vi/agents/cli/webhook-listen)
- [API hoàn tiền](https://developer.sepay.vn/vi/sepay-api/v2/hoan-tien)

## Kết quả kiểm tra ngày 20/11/2026

- Payment build và 4 backend tests đạt; FE lint, TypeScript và production build đạt. Không thêm framework test FE.
- Booking thử trên web hiển thị QR đúng amount/mã, sandbox notice, mobile không tràn ngang.
- Mô phỏng khoản thu đúng mã/số tiền: webhook HTTPS 201, Payment RECEIVED có allocation và Booking CONFIRMED. Web hiển thị Đã xác nhận và ẩn QR, không có lỗi runtime.
- Tunnel trả 404 cho API ngoài webhook, request webhook thiếu khóa trả 401. CLI listen phiên 0.1.9 hiện trả 401; dùng runner HTTPS thay vì bỏ xác thực.
- Dùng lại tài khoản/khóa sandbox trong cấu hình dev đã kiểm chứng trước đây; không cần tạo mới. Hai booking demo đã xác nhận được giữ để xem kết quả. Các ca refund trước đây xem báo cáo API ngày 19/11; lần này tập trung QR → thu tiền sandbox → xác nhận trên FE.
