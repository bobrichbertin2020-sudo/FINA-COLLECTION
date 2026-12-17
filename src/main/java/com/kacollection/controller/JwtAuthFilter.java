package com.kacollection.controller;

import java.io.IOException;
import java.util.List;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Reads Authorization: Bearer &lt;jwt&gt;, validates via JwtService,
 * and sets ROLE_buyer / ROLE_seller authentication. Public routes
 * (storefront checkout, product reads, /auth/*) are still permitted
 * in SecurityConfig even without a token.
 */
@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwt;

    public JwtAuthFilter(JwtService jwt) {
        this.jwt = jwt;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        // Auth endpoints never need a token (except change-password, which is
        // a signed-in self-service action); also skip non-API static assets.
        if ("/api/auth/change-password".equals(path)) return false;
        return path.startsWith("/api/auth/") || !path.startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7).trim();
            try {
                if (jwt.isValid(token)) {
                    Claims claims = jwt.parse(token);
                    String email = claims.getSubject();
                    String role = String.valueOf(claims.getOrDefault("role", "buyer"));
                    Object uid = claims.getOrDefault("uid", 0);
                    var authorities = List.of(
                            new SimpleGrantedAuthority("ROLE_" + role.toLowerCase()));
                    var auth = new UsernamePasswordAuthenticationToken(
                            email + "|" + uid, null, authorities);
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            } catch (Exception ex) {
                SecurityContextHolder.clearContext();
            }
        }
        chain.doFilter(request, response);
    }
}
