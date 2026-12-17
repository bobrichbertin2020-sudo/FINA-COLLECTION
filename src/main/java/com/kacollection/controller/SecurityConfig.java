package com.kacollection.controller;

import java.util.Map;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Stateless JWT gating. Public: product reads, order creation (checkout),
 * auth endpoints, static frontend. Seller-only: product writes, order/user reads,
 * order status changes.
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
    }

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(eh -> eh
                        .authenticationEntryPoint((req, res, ex) -> {
                            res.setStatus(HttpStatus.UNAUTHORIZED.value());
                            res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            res.getWriter().write("{\"error\":\"Authentication required.\"}");
                        })
                        .accessDeniedHandler((req, res, ex) -> {
                            res.setStatus(HttpStatus.FORBIDDEN.value());
                            res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            res.getWriter().write("{\"error\":\"Admin access required.\"}");
                        }))
                .authorizeHttpRequests(auth -> auth
                        // Public auth + storefront
                        .requestMatchers(HttpMethod.POST, "/api/auth/change-password").authenticated()
                        .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/submit-form",
                                "/api/forgot-password", "/api/reset-password")
                        .permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/products/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/storefront/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/orders").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/orders/batch").permitAll()
                        // Buyer self-service (any signed-in user)
                        .requestMatchers("/api/users/me").authenticated()
                        // Seller-only
                        .requestMatchers(HttpMethod.GET, "/api/admin/**").hasRole("seller")
                        .requestMatchers("/api/admin/settings/**").hasRole("seller")
                        .requestMatchers(HttpMethod.DELETE, "/api/users/**").hasRole("seller")
                        .requestMatchers(HttpMethod.PATCH, "/api/users/**").hasRole("seller")
                        .requestMatchers(HttpMethod.GET, "/api/email/status").hasRole("seller")
                        .requestMatchers(HttpMethod.GET, "/api/orders", "/api/orders/**").hasRole("seller")
                        .requestMatchers(HttpMethod.GET, "/api/users", "/api/users/**").hasRole("seller")
                        .requestMatchers(HttpMethod.POST, "/api/products/**").hasRole("seller")
                        .requestMatchers(HttpMethod.PUT, "/api/products/**").hasRole("seller")
                        .requestMatchers(HttpMethod.PATCH, "/api/products/**").hasRole("seller")
                        .requestMatchers(HttpMethod.DELETE, "/api/products/**").hasRole("seller")
                        .requestMatchers(HttpMethod.PATCH, "/api/orders/**").hasRole("seller")
                        .requestMatchers(HttpMethod.DELETE, "/api/orders/**").hasRole("seller")
                        // Everything else (static frontend, health) stays open
                        .anyRequest().permitAll())
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
