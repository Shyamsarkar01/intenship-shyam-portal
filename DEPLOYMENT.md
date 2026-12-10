# Production Deployment

## 1. Build and run

1. Copy `server/.env.example` to `server/.env` and set every required secret.
2. Set `NODE_ENV=production`, `CLIENT_URL=https://your-domain.com`, and a strong `JWT_SECRET`.
3. Configure a production MongoDB URI and run `npm run test:db`.
4. Configure SMTP, Cloudinary, Razorpay live keys, webhook secret, and WhatsApp number.
5. Start with Docker:

```powershell
docker compose up -d --build
```

The application listens on port `5000`.

## 2. Domain and SSL

Put a reverse proxy such as Nginx or a managed load balancer in front of port `5000`.
Configure DNS for the frontend/API domain and obtain an SSL certificate from a provider such as Let's Encrypt.
Force HTTPS and set `CLIENT_URL` to the public HTTPS URL.

## 3. Database backup

Install MongoDB Database Tools, including `mongodump`, on the server.

```powershell
npm run backup:db
```

Backups are written to `backups/<timestamp>`.
Schedule this command daily and copy backups to encrypted external storage.

## 4. External services

- **MongoDB:** use a managed production cluster or a secured MongoDB host.
- **SMTP:** configure verified sender credentials and production from address.
- **Cloudinary:** configure cloud name, API key, and API secret.
- **Razorpay:** switch from test keys to live keys and register `/api/payments/webhook` with the live webhook secret.
- **SEO:** replace `example.com` in `client/public/sitemap.xml` with the real domain.

## 5. Launch checks

1. Run `npm run test:server`.
2. Run `npm run test:client`.
3. Run `npm run build`.
4. Verify `/api/health`, login, registration, payment webhook, file uploads, and certificate verification.
