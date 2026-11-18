# Tiện ích kỹ thuật dùng chung tối thiểu

**Khung dự kiến, chưa có implementation.** Có thể dùng cho logger/correlation, config validation, envelope helpers và error serialization nhỏ.

Không chia sẻ domain model/ORM entities/transaction manager giữa các DB. Không xây framework Saga/broker tổng quát trước khi có vertical slice. Mỗi service vẫn sở hữu transaction boundary, retry policy và quyền của mình.

Tham chiếu: [quy tắc phụ thuộc](../../docs/architecture/ARCHITECTURE.md).
