# Payment Service

**Khung NestJS dự kiến, chưa có mã chạy.** Sở hữu `payment_db`.

Module: attempts, transfer instructions, receipts/allocation, provider aliases, reconciliation, refunds và review. SePayTransferAdapter dùng bank-transfer Webhooks/API v2 sandbox; test adapter riêng tạo decline/fault có kiểm soát.

PreparePayment chuẩn bị QR, không tự charge tài khoản khách. Chỉ receipt hợp lệ được allocate; payment success chưa là booking confirmed. API UUID khác webhook ID; bank reference không unique. Refund intent/key phải bền trước HTTP; status cuối từ provider, không suy ra chỉ từ outgoing webhook.

Không tính giá mùa/lịch phòng, không chứa Saga coordinator. Không tạo provider_sim_db. Credential chỉ backend, không Git/frontend/log.

Thư mục: `src/entrypoints`, `src/core`, `src/data`, `src/bootstrap`, `database/migrations`, `test`. Adapter con chỉ thêm khi bắt đầu triển khai.

Tham chiếu: [FR-PY / BR tài chính](../../docs/requirements/SRS.md), [API](../../docs/contracts/HTTP_API.md), evidence SePay (`tools/sepay-spike/RESULTS.md`, tài liệu local, không đi kèm Git). Spike cũ không phải code service này.
