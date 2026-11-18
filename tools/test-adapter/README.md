# Test adapter và fault fixtures

**Chỉ giữ vị trí thiết kế, chưa có mã.** Đây không phải provider simulator/service thường trực và không cần provider_sim_db cho demo chính.

Adapter Payment dự kiến hỗ trợ decline xác định, delayed observation, lỗi trước/sau commit hoặc refund response loss theo attempt/operation được chỉ định. Hook chỉ trong profile test, không route qua public Gateway; Customer không được chọn outcome.

Nếu dùng adapter để chứng minh restart/unknown thì intent/ledger của fixture phải bền và độc lập đúng fault boundary, không dùng Map RAM để tuyên bố chống thu/hoàn trùng. SePay sandbox integration vẫn thử riêng vài giao dịch, không giả kết quả provider.

Tham chiếu: [UC-07/09/12](../../docs/requirements/USE_CASES.md), [ADR-004](../../docs/adr/ADR-004-SEPAY-AND-TEST-ADAPTER.md).
