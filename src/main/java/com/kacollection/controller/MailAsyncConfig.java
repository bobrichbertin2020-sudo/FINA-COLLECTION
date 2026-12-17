package com.kacollection.controller;

import java.util.concurrent.Executor;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/** Bounded thread pool for fire-and-forget emails so checkout never waits on SMTP. */
@Configuration
@EnableAsync
public class MailAsyncConfig {

    @Bean("mailExecutor")
    Executor mailExecutor() {
        ThreadPoolTaskExecutor pool = new ThreadPoolTaskExecutor();
        pool.setCorePoolSize(2);
        pool.setMaxPoolSize(4);
        pool.setQueueCapacity(50);
        pool.setThreadNamePrefix("mail-");
        pool.initialize();
        return pool;
    }
}
