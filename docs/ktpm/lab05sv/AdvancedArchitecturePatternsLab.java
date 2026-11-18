import java.util.*;

/**
 * BÀI THỰC HÀNH MÔ PHỎNG: PHONG CÁCH VÀ MẪU KIẾN TRÚC HỆ THỐNG NÂNG CAO (V2)
 * 
 * 
 * Đọc kỹ yêu cầu và hoàn thiện các đoạn mã chứa nhãn // TODO 1 và // TODO 2.
 */
public class AdvancedArchitecturePatternsLab {

    // =========================================================================
    // 1. MÔ PHỎNG CIRCUIT BREAKER PATTERN (API GATEWAY RESILIENCE)
    // =========================================================================
    
    enum CircuitState {
        CLOSED,    // Đóng: Hệ thống bình thường, request đi qua
        OPEN,      // Mở: Ngắt kết nối, ngắt cuộc gọi ngay lập tức (Fallback Fast)
        HALF_OPEN  // Nửa mở: Thử nghiệm cho một vài request qua để kiểm tra sự phục hồi
    }

    static class CircuitBreaker {
        private final String serviceName;
        private final int failureThreshold; // Ngưỡng số lần lỗi liên tiếp để ngắt cầu dao (ví dụ: 3)
        private final long sleepWindowMs;   // Thời gian chờ ở trạng thái OPEN trước khi thử HALF_OPEN (ví dụ: 3000ms)

        private CircuitState state = CircuitState.CLOSED;
        private int failureCount = 0;
        private long lastStateChangeTime = System.currentTimeMillis();

        public CircuitBreaker(String serviceName, int failureThreshold, long sleepWindowMs) {
            this.serviceName = serviceName;
            this.failureThreshold = failureThreshold;
            this.sleepWindowMs = sleepWindowMs;
        }

        public CircuitState getState() {
            return state;
        }

        public void execute(Runnable primaryAction, Runnable fallbackAction) {
            long currentTime = System.currentTimeMillis();

            // =================================================================
            // NHIỆM VỤ 1 (// TODO 1): HOÀN THIỆN LOGIC CHUYỂN TRẠNG THÁI CẦU DAO
            // =================================================================
            // 1. Nếu state == OPEN:
            //    - Kiểm tra xem (currentTime - lastStateChangeTime) >= sleepWindowMs chưa?
            //    - Nếu ĐÃ ĐỦ thời gian chờ: Chuyển state = CircuitState.HALF_OPEN, in thông báo chuyển sang HALF_OPEN.
            //    - Nếu CHƯA ĐỦ thời gian chờ: In cảnh báo "[CIRCUIT OPEN] Ngắt kết nối khẩn cấp!", thực thi fallbackAction.run() và RETURN ngay.
            // =================================================================
            
            // TODO 1: Viết đoạn mã kiểm tra trạng thái OPEN tại đây
            // ...

            // Thực thi hành động chính
            try {
                primaryAction.run();

                // Nếu thành công trong trạng thái HALF_OPEN hoặc CLOSED -> Reset đếm lỗi
                if (state == HALF_OPEN) {
                    System.out.println("[CIRCUIT BREAKER] " + serviceName + " phuc hoi thanh cong! Chuyen state -> CLOSED.");
                    state = CircuitState.CLOSED;
                }
                failureCount = 0;
            } catch (Exception e) {
                failureCount++;
                System.out.println("[CIRCUIT BREAKER] " + serviceName + " gap su co (Loi lan " + failureCount + "): " + e.getMessage());

                // =============================================================
                // NHIỆM VỤ 1 BỔ SUNG (// TODO 1): KÍCH HOẠT NGẮT CẦU DAO KHI VƯỢT NGƯỠNG LỖI
                // =============================================================
                // - Kiểm tra nếu failureCount >= failureThreshold:
                //   -> Chuyển state = CircuitState.OPEN
                //   -> Cập nhật lastStateChangeTime = System.currentTimeMillis()
                //   -> In thông báo "[CIRCUIT OPEN] Đã vượt ngưỡng lỗi! Ngắt cầu dao khẩn cấp."
                // =============================================================
                
                // TODO 1: Viết đoạn mã chuyển trạng thái sang OPEN tại đây
                // ...

                // Thực thi hành động dự phòng Fallback
                fallbackAction.run();
            }
        }
    }

    // =========================================================================
    // 2. MÔ PHỎNG IDEMPOTENT CONSUMER PATTERN (RESILIENT MESSAGING)
    // =========================================================================

    static class Event {
        String eventId;
        String idempotencyKey;
        String eventType;
        String payload;

        public Event(String eventId, String idempotencyKey, String eventType, String payload) {
            this.eventId = eventId;
            this.idempotencyKey = idempotencyKey;
            this.eventType = eventType;
            this.payload = payload;
        }
    }

    static class InventoryServiceConsumer {
        // Mô phỏng bộ nhớ Redis/Database lưu các Key đã xử lý thành công
        private final Set<String> processedKeysStorage = new HashSet<>();
        private final Map<String, Integer> stockMap = new HashMap<>();

        public InventoryServiceConsumer() {
            stockMap.put("PROD_LAPTOP", 100);
        }

        public void processOrderCreatedEvent(Event event) {
            System.out.println("\n>>> [CONSUMER RECEIVED] Dang tiep nhan Event ID: " + event.eventId + " | Key: " + event.idempotencyKey);

            // =================================================================
            // NHIỆM VỤ 2 (// TODO 2): HOÀN THIỆN LỚP LỌC CHỐNG TRÙNG TIN NHẮN (IDEMPOTENCY)
            // =================================================================
            // 1. Trích xuất String key = event.idempotencyKey;
            // 2. Kiểm tra nếu processedKeysStorage.contains(key):
            //    -> In cảnh báo "[WARNING DUPLICATE] Key " + key + " da duoc xu ly truoc do! BO QUA TIN NHAN TRUNG."
            //    -> RETURN ngay lập tức (không trừ kho lần 2).
            // 3. Nếu chưa tồn tại:
            //    -> Thực thi trừ kho trong stockMap.
            //    -> Thêm key vào processedKeysStorage (processedKeysStorage.add(key)).
            //    -> In thông báo "[CONSUMER SUCCESS] Tru kho hang thanh cong cho don hang. So luong con: " + stockNew.
	    //    Nếu trừ không thành công:	
            //    -> In thông báo "[CONSUMER ERROR] Het hang trong kho!"
            // =================================================================

            // TODO 2: Viết đoạn mã kiểm tra Idempotency Key tại đây
            // ...
        }
    }

    // =========================================================================
    // 3. CHƯƠNG TRÌNH CHẠY THỬ NGHIỆM ĐỐI CHIẾU
    // =========================================================================

    public static void main(String[] args) throws InterruptedException {
        System.out.println("=================================================================");
        System.out.println("  MO PHONG: RESILIENT MESSAGING & CIRCUIT BREAKER");
        System.out.println("=================================================================");

        // ---------------------------------------------------------------------
        // THỬ NGHIỆM 1: MÔ PHỎNG CIRCUIT BREAKER PATTERN
        // ---------------------------------------------------------------------
        System.out.println("\n--- PHAN 1: MO PHONG CIRCUIT BREAKER TAI API GATEWAY ---");
        CircuitBreaker cb = new CircuitBreaker("PaymentService", 3, 2000); // Ngưỡng 3 lỗi, sleep 2s

        Runnable primaryCallSuccess = () -> System.out.println("[PRIMARY CALL] Goi PaymentService -> THANH CONG (200 OK)");
        Runnable primaryCallFail = () -> {
            throw new RuntimeException("503 Service Unavailable (Payment Timeout)");
        };
        Runnable fallbackCall = () -> System.out.println("[FALLBACK ACTION] Kich hoat cau tra loi du phong: \"Dich vu thanh toan tam thoi bao tri, vui long thu lai sau!\"
");

        // Gọi 2 lần thành công
        cb.execute(primaryCallSuccess, fallbackCall);
        cb.execute(primaryCallSuccess, fallbackCall);

        // Gọi 3 lần thất bại liên tiếp để kích hoạt ngắt Cầu dao (CLOSED -> OPEN)
        System.out.println("\n--> Gui 3 Request lien tiep gap loi de kich ngat cau dao...");
        cb.execute(primaryCallFail, fallbackCall);
        cb.execute(primaryCallFail, fallbackCall);
        cb.execute(primaryCallFail, fallbackCall);

        // Gọi lần 4 khi cầu dao đang OPEN (Thấy hiệu ứng Fallback Fast ngay lập tức)
        System.out.println("--> Gui Request thu 4 khi Circuit dang OPEN:");
        cb.execute(primaryCallSuccess, fallbackCall);

        // Chờ 2.2 giay de het thoi gian sleepWindowMs (2000ms)
        System.out.println("--> Cho 2.2 giay de Het thoi gian Sleep Window...");
        Thread.sleep(2200);

        // Gọi lần 5: Circuit Breaker chuyển sang HALF_OPEN và kiểm tra thử nghiệm
        System.out.println("--> Gui Request thu 5 sau khi het Sleep Window:");
        cb.execute(primaryCallSuccess, fallbackCall);

        // ---------------------------------------------------------------------
        // THỬ NGHIỆM 2: MÔ PHỎNG IDEMPOTENT CONSUMER PATTERN
        // ---------------------------------------------------------------------
        System.out.println("\n-----------------------------------------------------------------");
        System.out.println("--- PHAN 2: MO PHONG IDEMPOTENT CONSUMER CHONG TRUNG TIN NHAN ---");
        System.out.println("-----------------------------------------------------------------");

        InventoryServiceConsumer consumer = new InventoryServiceConsumer();

        Event event1 = new Event("EVT_001", "KEY_ORD_9901", "OrderCreated", "Laptop ASUS");
        Event event1Duplicate = new Event("EVT_002", "KEY_ORD_9901", "OrderCreated", "Laptop ASUS (Gui lai do dut mang)");
        Event event2 = new Event("EVT_003", "KEY_ORD_9902", "OrderCreated", "MacBook Pro");

        // Xử lý Event 1 lần đầu
        consumer.processOrderCreatedEvent(event1);

        // Xử lý Event 1 bị bắn lặp lần 2 (At-least-once delivery)
        consumer.processOrderCreatedEvent(event1Duplicate);

        // Xử lý Event 2 mới
        consumer.processOrderCreatedEvent(event2);

        System.out.println("\n=================================================================");
        System.out.println("  => KET LUAN: HOAN THANH MO PHONG CIRCUIT BREAKER VÀ IDEMPOTENCY!");
        System.out.println("=================================================================");
    }
}
