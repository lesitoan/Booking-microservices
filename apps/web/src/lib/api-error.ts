const messages: Record<string, string> = {
  PROPERTY_UNAVAILABLE:
    "Lịch phòng tạm thời chưa sẵn sàng. Vui lòng tải lại sau.",
  INVALID_STAY:
    "Ngày nhận từ hôm nay đến 365 ngày tới; mỗi kỳ lưu trú từ 1 đến 30 đêm.",
  VALIDATION_ERROR:
    "Thông tin gửi chưa hợp lệ. Vui lòng kiểm tra các trường và thử lại.",
  PROPERTY_NOT_ACCEPTING_BOOKINGS: "Cơ sở đang tạm ngừng nhận đặt phòng mới.",
  ROOM_INACTIVE: "Phòng này hiện không nhận đặt mới.",
  ACTIVE_RESERVATIONS_EXIST:
    "Chưa thể tắt phòng vì còn lượt giữ hoặc đặt phòng có hiệu lực.",
  CAPACITY_EXCEEDED: "Số khách vượt sức chứa của phòng.",
  NOT_FOUND: "Không tìm thấy dữ liệu hoặc bạn không có quyền xem.",
  UNAUTHORIZED: "Phiên đã hết hạn. Vui lòng đăng nhập lại.",
  IDEMPOTENCY_CONFLICT:
    "Yêu cầu này đã được ghi nhận với nội dung khác. Hãy tải lại dữ liệu.",

  INVALID_CREDENTIALS: "Email hoặc mật khẩu chưa chính xác.",
  CURRENT_PASSWORD_INVALID: "Mật khẩu hiện tại chưa chính xác.",
  SESSION_REVOKED: "Phiên đã hết hiệu lực. Vui lòng đăng nhập lại.",
  ACCOUNT_LOCKED: "Tài khoản đã bị khóa. Vui lòng liên hệ cơ sở lưu trú.",
  ACTIVE_BOOKING_EXISTS:
    "Chưa thể khóa tài khoản vì khách còn đơn đặt phòng đang hoạt động.",
  ACCOUNT_CHANGE_PENDING:
    "Thay đổi đang chờ xử lý. Vui lòng thử lại cùng thao tác.",
  EMAIL_ALREADY_EXISTS: "Email này đã được đăng ký.",
  ROOM_UNAVAILABLE:
    "Phòng vừa hết trống trong khoảng ngày này. Vui lòng chọn ngày khác.",
  QUOTE_EXPIRED: "Báo giá đã hết hạn. Vui lòng lấy báo giá mới.",
  QUOTE_ALREADY_USED: "Báo giá đã được dùng. Hãy xem lại lịch sử đặt phòng.",
  INVALID_STATE:
    "Trạng thái hiện tại không cho phép thao tác này. Vui lòng tải lại đơn.",
  CHECK_IN_CODE_INVALID:
    "Mã nhận phòng chưa đúng. Kiểm tra lại mã khách cung cấp.",
  CANCELLATION_PENDING: "Đơn đang có yêu cầu hủy chờ duyệt.",
  CANCELLATION_WINDOW_CLOSED: "Đơn đã hết thời hạn gửi yêu cầu hủy.",
  CANCELLATION_TERMS_CHANGED:
    "Số tiền hoàn đã đổi. Vui lòng xem lại trước khi gửi yêu cầu.",
  VERSION_CONFLICT: "Dữ liệu vừa thay đổi. Vui lòng tải lại trước khi lưu.",
  REQUEST_IN_PROGRESS: "Yêu cầu đang được xử lý. Vui lòng chờ rồi thử lại.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  DEPENDENCY_UNAVAILABLE: "Máy chủ tạm thời chưa sẵn sàng. Bạn có thể thử lại.",
  DEPENDENCY_TIMEOUT:
    "Chưa nhận được kết quả. Yêu cầu có thể đã được ghi nhận; hãy thử lại cùng thao tác.",
  TOO_MANY_REQUESTS: "Bạn thao tác quá nhanh. Vui lòng chờ một chút.",
};
export function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "data" in error) {
    const data = error.data as
      | { error?: { code?: string; message?: string }; correlationId?: string }
      | undefined;
    const code = data?.error?.code;
    return (
      (code && messages[code]) ||
      data?.error?.message ||
      "Không thể hoàn tất yêu cầu. Vui lòng thử lại."
    );
  }
  return "Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.";
}
