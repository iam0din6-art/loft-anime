# Security Policy & Hardening

## Architecture Safeguards
Anime Loft enforces strict server-side validation across all serverless API routes (`/api/v1/*`):

- **SSRF & Network Hardening**: Media and MangaDex proxy endpoints strictly validate HTTPS URLs, enforce host allowlists, reject localhost/loopback/link-local/RFC1918 private IPs, check MIME types (`image/*`, blocking `image/svg+xml` script vectors), and enforce payload size limits (`15 MB` images / `64 MB` offline streams).
- **Server-Side `+18 / NSFW` Gating**: Explicit anime and MangaDex `erotica`/`pornographic` queries require the `loft_nsfw=1` cookie validated strictly on the server before querying or returning results.
- **Input & Room Sanitization**: Watch Party room IDs (`^[A-Z0-9]{4,12}$`), chat strings, and Discord RPC relay keys (`^[a-zA-Z0-9_-]{8,64}$`) are validated, stripped of control characters and HTML brackets (`< >`), length-capped, and stored in bounded volatile memory with automatic TTL cleanup.
- **Zero Hardcoded Secrets**: All OAuth secrets (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `SIMKL_CLIENT_ID`, etc.) are read exclusively from server environment variables (`.env.local` / deployment platform env) and never committed or exposed to client bundles.

## Reporting a Vulnerability
If you discover a security vulnerability, SSRF bypass, XSS vector, or secret exposure:
1. **Do not** open a public issue with exploit steps.
2. Report privately through GitHub **Security Advisories** (*Security → Advisories → Report a vulnerability*) or contact the maintainers privately on the community Discord server listed in `README.md`.
