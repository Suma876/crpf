# teap_backend/settings.py
# CRPF TEAP — Django Secure Configuration
# Air-Gapped NIC Deployment | Zero-Persistence | Defense-Grade Security

import os
from pathlib import Path
from datetime import timedelta

BASE_DIR = Path(__file__).resolve().parent.parent

# ─── Core Security ──────────────────────────────────────────────────────
SECRET_KEY = os.environ['DJANGO_SECRET_KEY']  # NEVER hardcode — set in env
DEBUG = False  # NEVER True in production
ALLOWED_HOSTS = os.environ.get('ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',')

# ─── Applications ────────────────────────────────────────────────────────
INSTALLED_APPS = [
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',

    # Third-party
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',
    'graphene_django',
    'django_ratelimit',

    # TEAP apps
    'apps.authentication',
    'apps.bidders',
    'apps.evaluation',
    'apps.audit',
    'apps.documents',
]

# ─── Middleware (ORDER MATTERS) ───────────────────────────────────────────
MIDDLEWARE = [
    # Security first
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',

    # Session
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',

    # CSRF
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',

    # Custom TEAP middleware
    'apps.audit.middleware.AuditLoggingMiddleware',
    'apps.documents.middleware.ZeroPersistenceMiddleware',
]

ROOT_URLCONF = 'teap_backend.urls'
WSGI_APPLICATION = 'teap_backend.wsgi.application'

# ─── Database — PostgreSQL (Private, on-premise) ────────────────────────
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.environ.get('DB_NAME', 'teap_db'),
        'USER': os.environ.get('DB_USER', 'teap_user'),
        'PASSWORD': os.environ['DB_PASSWORD'],
        'HOST': os.environ.get('DB_HOST', 'localhost'),
        'PORT': os.environ.get('DB_PORT', '5432'),
        'OPTIONS': {
            'sslmode': 'require',     # TLS required
            'connect_timeout': 5,
        },
        'CONN_MAX_AGE': 60,
    }
}

# ─── Caching — Redis (in-memory, on-premise) ─────────────────────────────
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.redis.RedisCache',
        'LOCATION': os.environ.get('REDIS_URL', 'redis://127.0.0.1:6379/1'),
    }
}

# ─── Django REST Framework ───────────────────────────────────────────────
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],
    'DEFAULT_PARSER_CLASSES': [
        'rest_framework.parsers.JSONParser',
        'rest_framework.parsers.MultiPartParser',
    ],
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': '20/hour',
        'user': '200/hour',
    },
    'EXCEPTION_HANDLER': 'apps.core.exceptions.custom_exception_handler',
}

# ─── JWT Configuration ───────────────────────────────────────────────────
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=8),       # Shift length
    'REFRESH_TOKEN_LIFETIME': timedelta(hours=8),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'ALGORITHM': 'HS256',
    'AUTH_HEADER_TYPES': ('Bearer',),
    'AUTH_COOKIE': 'teap_access',                      # httpOnly cookie
    'AUTH_COOKIE_HTTP_ONLY': True,
    'AUTH_COOKIE_SECURE': True,
    'AUTH_COOKIE_SAMESITE': 'Strict',
}

# ─── CORS — Only allow the frontend origin ────────────────────────────────
CORS_ALLOWED_ORIGINS = [
    os.environ.get('FRONTEND_URL', 'https://teap.crpf.nic.in'),
]
CORS_ALLOW_CREDENTIALS = True
CORS_URLS_REGEX = r'^/api/.*$'

# ─── CSRF ────────────────────────────────────────────────────────────────
CSRF_COOKIE_SECURE = True
CSRF_COOKIE_HTTPONLY = True
CSRF_COOKIE_SAMESITE = 'Strict'
CSRF_TRUSTED_ORIGINS = [
    os.environ.get('FRONTEND_URL', 'https://teap.crpf.nic.in'),
]

# ─── Security Middleware Settings ────────────────────────────────────────
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Strict'
SESSION_EXPIRE_AT_BROWSER_CLOSE = True
SESSION_COOKIE_AGE = 28800  # 8 hours

# ─── Password Validation ─────────────────────────────────────────────────
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator', 'OPTIONS': {'min_length': 12}},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

# ─── Custom Auth Model ────────────────────────────────────────────────────
AUTH_USER_MODEL = 'authentication.TeapUser'

# ─── GraphQL ────────────────────────────────────────────────────────────
GRAPHENE = {
    'SCHEMA': 'teap_backend.schema.schema',
    'MIDDLEWARE': [
        'graphql_jwt.middleware.JSONWebTokenMiddleware',
    ],
}

# ─── File Upload — Strict limits (documents processed in-memory) ─────────
FILE_UPLOAD_HANDLERS = [
    'django.core.files.uploadhandler.MemoryFileUploadHandler',
    # Do NOT use TemporaryFileUploadHandler — zero persistence policy
]
FILE_UPLOAD_MAX_MEMORY_SIZE = 52428800  # 50MB
DATA_UPLOAD_MAX_MEMORY_SIZE = 52428800

# ─── MinIO (On-premise S3-compatible — Audit logs & hashes only) ─────────
MINIO_ENDPOINT = os.environ.get('MINIO_ENDPOINT', 'localhost:9000')
MINIO_ACCESS_KEY = os.environ.get('MINIO_ACCESS_KEY', '')
MINIO_SECRET_KEY = os.environ.get('MINIO_SECRET_KEY', '')
MINIO_SECURE = True
MINIO_BUCKET_AUDIT = 'teap-audit-logs'

# ─── Logging ─────────────────────────────────────────────────────────────
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'secure': {
            'format': '[{levelname}] {asctime} | {name} | {message}',
            'style': '{',
            # NOTE: Never log request bodies or passwords
        },
    },
    'handlers': {
        'file': {
            'level': 'INFO',
            'class': 'logging.handlers.RotatingFileHandler',
            'filename': '/var/log/teap/app.log',
            'maxBytes': 10 * 1024 * 1024,
            'backupCount': 10,
            'formatter': 'secure',
        },
        'security': {
            'level': 'WARNING',
            'class': 'logging.handlers.RotatingFileHandler',
            'filename': '/var/log/teap/security.log',
            'maxBytes': 10 * 1024 * 1024,
            'backupCount': 20,
            'formatter': 'secure',
        },
    },
    'loggers': {
        'django': {'handlers': ['file'], 'level': 'INFO'},
        'django.security': {'handlers': ['security'], 'level': 'WARNING', 'propagate': False},
        'teap': {'handlers': ['file', 'security'], 'level': 'INFO'},
    },
}

# ─── Ollama (Local Llama 3) ────────────────────────────────────────────
OLLAMA_BASE_URL = os.environ.get('OLLAMA_URL', 'http://localhost:11434')
OLLAMA_MODEL = 'llama3'

# ─── Microsoft Presidio ───────────────────────────────────────────────
PRESIDIO_ANALYZER_URL = os.environ.get('PRESIDIO_ANALYZER', 'http://localhost:5001')
PRESIDIO_ANONYMIZER_URL = os.environ.get('PRESIDIO_ANONYMIZER', 'http://localhost:5002')

# ─── Internationalization ────────────────────────────────────────────────
LANGUAGE_CODE = 'en-in'
TIME_ZONE = 'Asia/Kolkata'
USE_I18N = True
USE_TZ = True

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
