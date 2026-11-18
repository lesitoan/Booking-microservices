public class PaymentSagaService {
    private final SimpleEventBroker broker;
    private final double customerBalance = 50000.0; // Số dư ví chỉ có 50.000 VND

    public PaymentSagaService(SimpleEventBroker broker) {
        this.broker = broker;
        broker.subscribeOrderCreated(this::onOrderCreatedAndReserved);
    }

    // =========================================================================
    // TODO 4: XỬ LÝ LỖI NGHIỆP VỤ VÀ PHÁT TÍN HIỆU SAGA
    // =========================================================================
    private void onOrderCreatedAndReserved(OrderSagaEvent event) {
        try { Thread.sleep(500); } catch (InterruptedException ignored) {}

        double totalCost = event.quantity * event.price;
        System.out.println("[PAYMENT DB] Xu ly thanh toan cho don " + event.orderId + ". Can: " + totalCost + " VND, So du vi: " + customerBalance + " VND");
        
        // TODO 4.1: Kiểm tra nếu totalCost > customerBalance:
        //           - In log lỗi nghiệp vụ (Business Fault): Số dư không đủ!
        //           - Đổi event.status = "PAYMENT_FAILED".
        //           - Gọi broker.publishPaymentFailed(event) để kích hoạt chuỗi bù trừ!
        
        // TODO 4.2: Ngược lại (đủ tiền):
        //           - In log trừ tiền thành công.
        //           - Đổi event.status = "COMPLETED".
    }
}
