public class SagaTransactionDemo {
    public static void main(String[] args) throws InterruptedException {
        SimpleEventBroker broker = new SimpleEventBroker();
        InventorySagaService inventoryService = new InventorySagaService(broker);
        PaymentSagaService paymentService = new PaymentSagaService(broker);

        System.out.println("=== THU NGHIEM GIAO DICH PHAN TAN SAGA (CHOREOGRAPHY) ===");
        System.out.println("Ton kho ban dau: " + inventoryService.getCurrentStock());

        // Đặt mua 2 món, giá 80.000 VND/món -> Tổng 160.000 VND (Vượt quá 50.000 VND số dư ví)
        String orderId = "ORD-2026-X";
        OrderSagaEvent newOrder = new OrderSagaEvent(orderId, "MACBOOK-M3", 2, 80000.0, "CREATED");

        // Bắt đầu chuỗi Saga
        broker.publishOrderCreated(newOrder);

        // Chờ các thread bất đồng bộ chạy xong
        Thread.sleep(2000);

        System.out.println("\n[KET QUA CUOI CUNG]");
        System.out.println("Trang thai giao dich: " + newOrder.status);
        System.out.println("Ton kho sau khi hoan tat Saga: " + inventoryService.getCurrentStock());
    }
}
