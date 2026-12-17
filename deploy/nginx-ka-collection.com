# KA Collection — nginx site (frontend dist/ + /api proxy to Spring Boot).
# Install: cp deploy/nginx-ka-collection.com /etc/nginx/sites-available/ka-collection.com
#          ln -s /etc/nginx/sites-available/ka-collection.com /etc/nginx/sites-enabled/
#          nginx -t && systemctl reload nginx
# Frontend dist/ must live at /var/www/ka-collection/dist (built from the kaCollection repo).
server {
    listen 80;
    server_name ka-collection.com www.ka-collection.com;

    root /var/www/ka-collection/dist;
    index index.html;

    # API -> Spring Boot (same machine, internal port only).
    # No trailing slash: full /api/... path is preserved.
    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 10s;
        proxy_read_timeout 60s;
    }

    # SPA fallback — React Router handles the rest
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Static assets: cache hard, they are content-hashed by Vite
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}
