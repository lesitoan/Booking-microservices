public class OrderSagaEvent {
    public String orderId;
    public String productId;
    public int quantity;
    public double price;
    public String status; // "CREATED", "STOCK_RESERVED", "PAYMENT_FAILED", "COMPENSATED"

    public OrderSagaEvent(String orderId, String productId, int quantity, double price, String status) {
        this.orderId = orderId;
        this.productId = productId;
        this.quantity = quantity;
        this.price = price;
        this.status = status;
    }
}
