# Thanh toán thử nghiệm trên web

## Chạy lại đúng môi trường

Từ root dự án:

```powershell
node infra/docker/start-sandbox.mjs --https
```

Lệnh kiểm tra Payment dev là sandbox, đối chiếu tài khoản/webhook bằng SePay CLI, dừng bộ `config/test` và chạy `config/dev` ở Gateway `http://localhost:18080`. Không xóa volume hoặc dữ liệu của bộ test. Tham số `--https` mở proxy chỉ cho POST `/webhooks/sepay`, chạy cloudflared có sẵn và cập nhật đúng webhook sandbox sang URL HTTPS tạm với API Key/xác thực thanh toán. Giữ terminal này mở để webhook hoạt động. Dùng HTTPS vì CLI listen 0.1.9 trong phiên kiểm tra chuyển callback bị 401; không bỏ xác thực. Mỗi lần khởi động đều đọc danh sách hiện tại, không lưu cứng ID tài khoản/webhook.

Muốn chỉ kiểm tra: dùng `--check --https`. Muốn chỉ chạy Docker: thêm `--backend-only`; khi đó phải mở đường nhận webhook riêng. `GATEWAY_PORT` mặc định 18080, có thể đổi trước khi chạy. Backend dùng các file `apps/<service>/.env.dev` độc lập. Không dùng `config/test/.env` để demo QR SePay: bộ đó sử dụng adapter giả lập nội bộ.

CLI đã có sẵn tại `tools/sepay-spike/node_modules/sepay-cli/bin/sepay.js` trên máy phát triển. Nếu dùng CLI cài ở nơi khác, đặt `SEPAY_CLI` thành đường dẫn executable. Script không tự cài CLI hoặc tạo token. Khi hết phiên, người dùng tự đăng nhập trong terminal:

```powershell
$env:SEPAY_LANG='vi'
node tools/sepay-spike/node_modules/sepay-cli/bin/sepay.js login
```

Chạy FE trong terminal khác:

```powershell
cd apps/web
npm run dev
```

Web ở `http://localhost:3001`; proxy `/api/v1` trỏ đến Gateway 18080. Identity/Gateway cho phép origin `http://localhost:3001` và `http://127.0.0.1:3001`. Cookie/tài khoản và booking của bộ test khác dữ liệu dev; nếu phiên cũ hết hiệu lực, đăng nhập lại hoặc đăng ký tài khoản Customer ở môi trường đang chạy.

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

Các biến trên đã có trong cấu hình dev của máy này. Script không in hoặc yêu cầu dán token/khóa vào chat. Giữ nguyên database/broker/credential thuộc mỗi service. Chọn quy tắc mã `BK` + 8 chữ số; giữ các quy tắc cũ cần cho fixture. Webhook bật xác thực thanh toán, nhận tiền vào, tài khoản chính/VA phù hợp. Runner HTTPS cập nhật duy nhất URL/khóa của webhook đúng tài khoản trong Test mode; không đổi webhook Live. Không đăng ký localhost làm URL webhook công khai.

## Thử thanh toán

1. Đăng nhập Customer, lấy báo giá, giữ phòng rồi bấm **Bắt đầu thanh toán**.
2. Web hiển thị nhãn **SePay Sandbox**, QR, số tiền và mã `BK…` do Payment trả về. Không chuyển tiền thật bằng ứng dụng ngân hàng.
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
