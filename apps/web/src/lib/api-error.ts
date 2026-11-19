const messages: Record<string, string> = {
  INVALID_CREDENTIALS: "Email hoặc mật khẩu chưa chính xác.",
  EMAIL_ALREADY_EXISTS: "Email này đã được đăng ký.",
  ROOM_UNAVAILABLE:
    "Phòng vừa được người khác giữ. Vui lòng chọn phòng hoặc ngày khác.",
  QUOTE_EXPIRED: "Báo giá đã hết hạn. Vui lòng lấy báo giá mới.",
  QUOTE_ALREADY_USED: "Báo giá đã được dùng. Hãy xem lại lịch sử đặt phòng.",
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
