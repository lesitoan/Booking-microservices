public class InventorySagaService {
    private int currentStock = 10; // Tồn kho ban đầu trong DB riêng

    public InventorySagaService(SimpleEventBroker broker) {
        broker.subscribeOrderCreated(this::onOrderCreated);
        broker.subscribePaymentFailed(this::onPaymentFailed);
    }

    // Giao dịch cục bộ xuôi (Local Transaction)
    private void onOrderCreated(OrderSagaEvent event) {
        System.out.println("[INVENTORY DB] Nhan ORDER_CREATED. Kiem tra va tru kho...");
        if (currentStock >= event.quantity) {
            currentStock -= event.quantity;
            System.out.println("[INVENTORY DB] Tru kho THANH CONG. Ton kho hien tai: " + currentStock);
            event.status = "STOCK_RESERVED";
        } else {
            System.err.println("[INVENTORY DB] Het hang!");
            event.status = "OUT_OF_STOCK";
        }
    }

    // =========================================================================
    // TODO 3: CÀI ĐẶT GIAO DỊCH BÙ TRỪ (COMPENSATING TRANSACTION)
    // =========================================================================
    private void onPaymentFailed(OrderSagaEvent event) {
        // TODO 3.1: In thông báo nhận được sự kiện PAYMENT_FAILED.
        // TODO 3.2: Thực hiện hành động ngược lại (Bù trừ): Cộng trả lại số lượng event.quantity vào currentStock.
        // TODO 3.3: In thông báo tồn kho sau khi đã hoàn tác an toàn.
        // TODO 3.4: Cập nhật event.status = "COMPENSATED".
    }

    public int getCurrentStock() { return currentStock; }
}
