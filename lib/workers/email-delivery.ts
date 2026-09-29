import { Worker } from 'bullmq';
import { sendImportAccountChoice, sendTripImportConfirmation, sendTripImportFailure } from '@/lib/mailer';
import { getRedisConnection, type EmailDeliveryJob } from '@/lib/queue';

export const emailDeliveryWorker = new Worker<EmailDeliveryJob>(
  'email-delivery',
  async (job) => {
    if (job.data.kind === 'trip-import-confirmation') {
      await sendTripImportConfirmation(job.data.options);
      return;
    }

    if (job.data.kind === 'import-account-choice') {
      await sendImportAccountChoice(job.data.options);
      return;
    }

    await sendTripImportFailure(job.data.options);
  },
  { connection: getRedisConnection() },
);

export default emailDeliveryWorker;
