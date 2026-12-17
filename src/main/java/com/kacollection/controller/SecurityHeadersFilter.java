package com.kacollection.controller;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Basic hardening headers for API + static frontend. CSP connect-src is env-driven. */
@Component
public class SecurityHeadersFilter extends OncePerRequestFilter {

    @org.springframework.beans.factory.annotation.Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:3000}")
    private String allowedOrigins;

    @org.springframework.beans.factory.annotation.Value("${app.csp.connect-src:}")
    private String extraConnectSrc;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        String connect = buildConnectSrc();
        response.setHeader("Content-Security-Policy",
                "default-src 'self'; img-src 'self' https: data:; script-src 'self'; style-src 'self' 'unsafe-inline' https:; connect-src " + connect);
        chain.doFilter(request, response);
    }

    private String buildConnectSrc() {
        java.util.LinkedHashSet<String> sources = new java.util.LinkedHashSet<>();
        sources.add("'self'");
        // Allow configured frontend origins + local dev ports to call the API.
        for (String origin : allowedOrigins.split(",")) {
            String o = origin.trim();
            if (!o.isEmpty()) sources.add(o);
        }
        sources.add("http://localhost:4000");
        sources.add("http://localhost:5173");
        if (extraConnectSrc != null) {
            for (String extra : extraConnectSrc.split("[\\s,]+")) {
                String e = extra.trim();
                if (!e.isEmpty()) sources.add(e);
            }
        }
        return String.join(" ", sources);
    }
}
