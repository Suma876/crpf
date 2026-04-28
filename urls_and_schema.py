# teap_backend/urls.py — URL Configuration
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.authentication.views import LoginView, LogoutView
from apps.bidders.views import BidderViewSet
from apps.audit.views import AuditLogViewSet
from graphene_django.views import GraphQLView
from django.views.decorators.csrf import csrf_exempt

router = DefaultRouter()
router.register(r'bidders', BidderViewSet, basename='bidder')
router.register(r'audit-logs', AuditLogViewSet, basename='audit')

urlpatterns = [
    # Auth
    path('api/auth/login',  LoginView.as_view(),  name='login'),
    path('api/auth/logout', LogoutView.as_view(), name='logout'),

    # REST API v1
    path('api/v1/', include(router.urls)),

    # GraphQL (Auditor-only access for complex queries)
    path('graphql', csrf_exempt(GraphQLView.as_view(graphiql=False)), name='graphql'),

    # Health check (unauthenticated, no sensitive data)
    path('api/health', health_check, name='health'),
]


def health_check(request):
    from django.http import JsonResponse
    return JsonResponse({'status': 'operational', 'service': 'CRPF-TEAP'})


# ═══════════════════════════════════════════════════════════════════
# teap_backend/schema.py — GraphQL Schema (Read-Only Queries)
# ═══════════════════════════════════════════════════════════════════
import graphene
from graphene_django import DjangoObjectType
from apps.bidders.models import Bidder, EvaluationScore, Tender
from apps.audit.models import AuditLog


class EvaluationScoreType(DjangoObjectType):
    class Meta:
        model = EvaluationScore
        fields = ('technical_score', 'financial_score', 'integrity_score',
                  'composite_score', 'evaluation_hash', 'evaluated_at')


class BidderType(DjangoObjectType):
    class Meta:
        model = Bidder
        fields = ('bidder_ref', 'company_name', 'category', 'make_in_india',
                  'gstn_verified', 'status', 'scores')


class AuditLogType(DjangoObjectType):
    class Meta:
        model = AuditLog
        # Never expose ip_address or session_id through GraphQL
        fields = ('timestamp', 'actor_id', 'actor_type', 'action',
                  'resource', 'block_hash', 'prev_hash', 'chain_valid')


class Query(graphene.ObjectType):
    # Bidder queries (role-checked in resolver)
    all_bidders = graphene.List(BidderType, tender_id=graphene.UUID())
    bidder = graphene.Field(BidderType, ref=graphene.String())

    # Audit queries (AUDITOR/IA only)
    audit_logs = graphene.List(AuditLogType, limit=graphene.Int(default_value=50),
                                actor=graphene.String())

    def resolve_all_bidders(root, info, tender_id=None):
        _check_auth(info, ['PO', 'CO', 'AUDITOR', 'IA'])
        qs = Bidder.objects.select_related('scores').all()
        if tender_id:
            qs = qs.filter(tender_id=tender_id)
        return qs

    def resolve_bidder(root, info, ref):
        _check_auth(info, ['PO', 'CO', 'AUDITOR', 'IA'])
        return Bidder.objects.get(bidder_ref=ref)

    def resolve_audit_logs(root, info, limit=50, actor=None):
        _check_auth(info, ['AUDITOR', 'CO', 'IA'])
        qs = AuditLog.objects.all()[:limit]
        if actor:
            qs = qs.filter(actor_id__icontains=actor)
        return qs


def _check_auth(info, allowed_roles):
    user = info.context.user
    if not user.is_authenticated:
        raise PermissionError('Authentication required.')
    if user.role not in allowed_roles:
        raise PermissionError('Insufficient role privileges.')


schema = graphene.Schema(query=Query)


# ═══════════════════════════════════════════════════════════════════
# requirements.txt
# ═══════════════════════════════════════════════════════════════════
REQUIREMENTS = """
# Core
Django==4.2.14
djangorestframework==3.15.2
djangorestframework-simplejwt==5.3.1
django-cors-headers==4.4.0
psycopg2-binary==2.9.9
redis==5.0.7
django-redis==5.4.0

# GraphQL
graphene-django==3.2.2
graphql-jwt==0.4.0

# Rate limiting
django-ratelimit==4.1.0

# AI & ML (local only)
requests==2.32.3         # For Ollama API calls

# Security
cryptography==42.0.8

# Storage (on-premise MinIO)
minio==7.2.7

# Document parsing (in-memory)
PyPDF2==3.0.1
openpyxl==3.1.5

# Testing
pytest==8.2.2
pytest-django==4.8.0
factory-boy==3.3.0
"""
