import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

public class SimpleEventBroker {
    private final List<Consumer<OrderSagaEvent>> orderCreatedSubscribers = new ArrayList<>();
    private final List<Consumer<OrderSagaEvent>> paymentFailedSubscribers = new ArrayList<>();

    public void subscribeOrderCreated(Consumer<OrderSagaEvent> sub) { orderCreatedSubscribers.add(sub); }
    public void subscribePaymentFailed(Consumer<OrderSagaEvent> sub) { paymentFailedSubscribers.add(sub); }

    public void publishOrderCreated(OrderSagaEvent event) {
        System.out.println("[BROKER] Ban su kien: ORDER_CREATED (Don hang: " + event.orderId + ")");
        new Thread(() -> orderCreatedSubscribers.forEach(s -> s.accept(event))).start();
    }

    public void publishPaymentFailed(OrderSagaEvent event) {
        System.out.println("[BROKER] Ban su kien: PAYMENT_FAILED (Don hang: " + event.orderId + " -> Bat dau luong bu tru)");
        new Thread(() -> paymentFailedSubscribers.forEach(s -> s.accept(event))).start();
    }
}
