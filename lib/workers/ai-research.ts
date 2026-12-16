import { Worker } from 'bullmq';
import { getRedisConnection, type AiResearchJob } from '@/lib/queue';
import { executeOrchestrator } from '@/lib/ai/agents/orchestrator';

export const aiResearchWorker = new Worker<AiResearchJob>(
  'ai-research',
  async (job) => {
    const { runId, conversationId, accountId, tripId, userId, content, mode } = job.data;

    await executeOrchestrator({
      runId,
      conversationId,
      accountId,
      tripId,
      userId,
      input: {
        content,
        mode,
        background: true,
      },
    });
  },
  { connection: getRedisConnection() }
);

export default aiResearchWorker;
