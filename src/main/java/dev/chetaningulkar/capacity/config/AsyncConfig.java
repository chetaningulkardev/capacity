package dev.chetaningulkar.capacity.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.TaskExecutor;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/**
 * Background delivery for outbound notifications (story 7.9).
 *
 * A small, bounded pool that discards work it cannot keep up with. Webhooks are the only
 * async work here, and a notification is worth strictly less than the request that
 * triggered it: if a chat provider is slow, the right outcome is a dropped message, not a
 * queue that grows until the application runs out of memory.
 */
@Configuration
@EnableAsync
public class AsyncConfig {

    @Bean(name = "applicationTaskExecutor")
    public TaskExecutor taskExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(4);
        executor.setQueueCapacity(50);
        executor.setThreadNamePrefix("webhook-");
        // Runs on the caller's thread once the queue is full rather than throwing. The
        // alternative surfaces a rejection as a failed HTTP request, which would make a
        // busy chat provider look like a broken sprint save.
        executor.setRejectedExecutionHandler(new java.util.concurrent.ThreadPoolExecutor.CallerRunsPolicy());
        executor.initialize();
        return executor;
    }
}
