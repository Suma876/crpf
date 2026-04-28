# CRPF TEAP — Tender Evaluation & Audit Portal
## "Securing the Shield, Accelerating the Force."

---

## Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | Next.js 14 + Chakra UI | Government-standard UI, RBAC rendering |
| **Charts** | Plotly.js | Score visualization, deviation analysis |
| **Middleware** | Django REST Framework | Zero-persistence API layer |
| **GraphQL** | Graphene-Django | Complex audit queries (Auditor role) |
| **Storage** | PostgreSQL (on-prem) | Encrypted procurement data |
| **Cache/Session** | Redis (on-prem) | JWT session management |
| **AI Engine** | Local Llama 3 via Ollama | Air-gapped multi-agent evaluation |
| **PII Redaction** | Microsoft Presidio (local) | Strip PAN, Aadhaar, names |
| **Audit Storage** | MinIO (on-prem) | SHA-256 chained audit logs |
| **Proxy** | Nginx | TLS termination, rate limiting |

---

## Architecture Overview

```
NIC Secure Network (Air-Gapped)
┌──────────────────────────────────────────────────────────────────┐
│                                                                    │
│  [Browser] ──HTTPS──► [Nginx TLS] ──► [Next.js Frontend :3000]  │
│                                               │                    │
│                                               │ /api/v1/*          │
│                                               ▼                    │
│                              [Django REST + GraphQL :8000]         │
│                              ┌────────────────────────┐           │
│                              │  Zero-Persistence      │           │
│                              │  Middleware            │           │
│                              │  (files in-memory only)│           │
│                              └──────────┬─────────────┘           │
│                    ┌─────────┬──────────┼──────────┬──────────┐   │
│                    ▼         ▼          ▼          ▼          ▼   │
│               [Postgres] [Redis]  [Ollama/     [Presidio]  [MinIO]│
│               (Encrypted) (Cache)  Llama 3]    (PII Strip) (Audit)│
│                                   (Air-Gapped AI)                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## Security Features

### 1. Authentication & Authorization
- **JWT** stored in `httpOnly`, `Secure`, `SameSite=Strict` cookies — never exposed to JavaScript
- **RBAC** with 4 roles: Procurement Officer (PO), Auditor, Commanding Officer (CO), Internal Affairs (IA)
- **Account lockout** after 5 failed attempts (30-minute lockout)
- **Rate limiting**: 10 login attempts per 10 minutes per IP

### 2. Data Security
- **Zero-Persistence**: Documents processed in-memory via Django. `MemoryFileUploadHandler` only — no disk writes.
- **PII Redaction**: Microsoft Presidio (local instance) strips PAN, Aadhaar, phone numbers before AI processing
- **Air-Gapped AI**: Llama 3 runs locally via Ollama — no data ever touches external APIs
- **Encryption at rest**: PostgreSQL with TLS, MinIO with server-side encryption

### 3. Audit & Integrity
- **SHA-256 Hash Chain**: Every action creates a block linked to the previous hash (blockchain-lite)
- **Immutable logs**: `AuditLog.save()` raises `PermissionError` on update; `delete()` is overridden to prevent deletion
- **Tamper detection**: Chain integrity can be verified at any time
- **RTI/Legal compliance**: Every AI decision has a "Fairness Receipt" with SHA-256 fingerprint

### 4. HTTP Security Headers
```
X-Frame-Options: DENY
Content-Security-Policy: default-src 'self'; connect-src 'self'
X-Content-Type-Options: nosniff
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

### 5. Network Security
- All services on internal Docker network (`internal: true` — no external internet)
- No ports exposed except Nginx (80/443)
- CORS restricted to `https://teap.crpf.nic.in` only

---

## AI Evaluation Scoring

| Pillar | Weight | Agent | Method |
|--------|--------|-------|--------|
| Technical Compliance | 45% | Agent-1 | Spec matching via Llama 3 |
| Financial & Eligibility | 35% | Agent-2 | Turnover/solvency via Llama 3 |
| Integrity & Trust | 20% | Agent-3 | Blacklist/media scan + Llama 3 |

**Composite Score** = (Technical × 0.45) + (Financial × 0.35) + (Integrity × 0.20)

---

## Deployment

```bash
# 1. Set environment variables
cp .env.example .env
# Edit .env with actual secrets

# 2. Pull Llama 3 model (requires internet once, then air-gap)
docker run --rm ollama/ollama pull llama3

# 3. Start all services
docker-compose up -d

# 4. Run Django migrations
docker-compose exec backend python manage.py migrate

# 5. Create initial IA user
docker-compose exec backend python manage.py create_teap_admin

# 6. Verify SHA-256 chain
docker-compose exec backend python manage.py verify_audit_chain
```

---

## RBAC Permission Matrix

| Feature | PO | AUDITOR | CO | IA |
|---------|----|---------|----|-----|
| Upload Documents | ✔ | ✗ | ✗ | ✗ |
| View Bidder List | ✔ | ✔ | ✔ | ✔ |
| View Evaluation Scores | ✔ | ✔ | ✔ | ✔ |
| Export CSV | ✗ | ✔ | ✔ | ✔ |
| View Audit Trail | ✗ | ✔ | ✔ | ✔ |
| Flag Bidder | ✗ | ✗ | ✔ | ✔ |
| Final Approval | ✗ | ✗ | ✔ | ✗ |
| Manage Users | ✗ | ✗ | ✗ | ✔ |
| GraphQL Access | ✗ | ✔ | ✗ | ✔ |

---

## File Structure

```
teap-frontend/               # Next.js Application
├── pages/
│   ├── index.tsx            # Login page
│   └── dashboard.tsx        # Main dashboard (all roles)
├── next.config.js           # Security headers & API proxy
└── package.json

teap-backend/                # Django Application
├── teap_backend/
│   ├── settings.py          # Secure configuration
│   ├── urls_and_schema.py   # URLs + GraphQL schema
├── apps/
│   ├── models.py            # All data models
│   └── views_and_services.py # Views, RBAC, AI engine, audit
└── docker-compose.yml       # Full stack deployment
```
