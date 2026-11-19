import { connect } from 'amqplib';
import { connectionUrl } from './config';

export function brokerUrl(service: 'booking' | 'inventory' | 'payment'): string {
  return connectionUrl(service.toUpperCase() + '_BROKER_URL', ['amqp:', 'amqps:']);
}

export function brokerConnection(service: 'booking' | 'inventory' | 'payment') {
  const url = new URL(brokerUrl(service));
  if (!url.searchParams.has('heartbeat')) url.searchParams.set('heartbeat', '15');
  return connect(url.href, { timeout: 2000 });
}

export async function brokerReady(service: 'booking' | 'inventory' | 'payment'): Promise<boolean> {
  const connection = await brokerConnection(service);
  connection.on('error', () => undefined);
  const channel = await connection.createChannel();
  await channel.close();
  await connection.close();
  return true;
}
