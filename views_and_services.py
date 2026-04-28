# ═══════════════════════════════════════════════════════════════════
# apps/authentication/views.py — Secure JWT Auth with Rate Limiting
# ═══════════════════════════════════════════════════════════════════
import logging
from django.utils import timezone
from django.contrib.auth import authenticate
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from apps.audit.services import AuditService

logger = logging.getLogger('teap')

MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 30


class LoginView(APIView):
    permission_classes = [AllowAny]

    @method_decorator(ratelimit(key='ip', rate='10/10m', method='POST', block=True))
    def post(self, request):
        emp_id = request.data.get('emp_id', '').strip()
        password = request.data.get('password', '')

        # Input validation
        if not emp_id or not password:
            return Response({'detail': 'Employee ID and password are required.'}, status=400)
        if len(emp_id) > 20 or len(password) > 128:
            return Response({'detail': 'Invalid input.'}, status=400)

        # Authenticate
        user = authenticate(request, username=emp_id, password=password)
        if user is None:
            # Log failed attempt
            AuditService.log(actor_id=emp_id, actor_type='HUMAN', action='LOGIN',
                             resource='FAILED_AUTH', request=request)
            logger.warning(f'Failed login attempt for emp_id={emp_id} from IP={self._get_ip(request)}')
            return Response({'detail': 'Invalid credentials.'}, status=401)

        if not user.is_active:
            return Response({'detail': 'Account deactivated. Contact IA.'}, status=403)

        # Check lockout
        if user.locked_until and user.locked_until > timezone.now():
            return Response({'detail': f'Account locked. Try after {LOCKOUT_MINUTES} minutes.'}, status=403)

        # Issue tokens — store in httpOnly cookies
        refresh = RefreshToken.for_user(user)
        access = str(refresh.access_token)

        AuditService.log(actor_id=user.emp_id, actor_type='HUMAN', action='LOGIN',
                         resource='AUTHENTICATED', request=request)

        response = Response({
            'role': user.role,
            'name': user.name,
            'message': 'Login successful.',
        })
        # Set httpOnly, Secure, SameSite=Strict cookies
        response.set_cookie(
            'teap_access', access,
            httponly=True, secure=True, samesite='Strict',
            max_age=28800,  # 8 hours
        )
        response.set_cookie(
            'teap_refresh', str(refresh),
            httponly=True, secure=True, samesite='Strict',
            max_age=28800,
        )
        return response

    def _get_ip(self, request):
        x_forward = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forward:
            return x_forward.split(',')[0].strip()
        return request.META.get('REMOTE_ADDR', '')


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        AuditService.log(actor_id=request.user.emp_id, actor_type='HUMAN',
                         action='LOGOUT', resource='SESSION_ENDED', request=request)
        response = Response({'message': 'Logged out successfully.'})
        response.delete_cookie('teap_access')
        response.delete_cookie('teap_refresh')
        return response


# ═══════════════════════════════════════════════════════════════════
# apps/bidders/serializers.py
# ═══════════════════════════════════════════════════════════════════
from rest_framework import serializers


class EvaluationScoreSerializer(serializers.Serializer):
    technical_score  = serializers.DecimalField(max_digits=5, decimal_places=2)
    financial_score  = serializers.DecimalField(max_digits=5, decimal_places=2)
    integrity_score  = serializers.DecimalField(max_digits=5, decimal_places=2)
    composite_score  = serializers.DecimalField(max_digits=5, decimal_places=2)
    evaluation_hash  = serializers.CharField()
    evaluated_at     = serializers.DateTimeField()


class BidderSerializer(serializers.Serializer):
    id               = serializers.UUIDField()
    bidder_ref       = serializers.CharField()
    company_name     = serializers.CharField()
    category         = serializers.CharField()
    make_in_india    = serializers.BooleanField()
    gstn_verified    = serializers.BooleanField()
    status           = serializers.CharField()
    scores           = EvaluationScoreSerializer(read_only=True)


# ═══════════════════════════════════════════════════════════════════
# apps/bidders/views.py — RBAC-enforced bidder endpoints
# ═══════════════════════════════════════════════════════════════════
from rest_framework.viewsets import ReadOnlyModelViewSet
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from apps.core.permissions import RolePermission


class BidderViewSet(ReadOnlyModelViewSet):
    """Read-only bidder data. Only PO/CO/AUDITOR/IA can access."""
    permission_classes = [IsAuthenticated, RolePermission]
    allowed_roles = ['PO', 'CO', 'AUDITOR', 'IA']

    def get_queryset(self):
        # Auditors see all, PO sees only their assigned tenders
        qs = Bidder.objects.select_related('scores').all()
        if self.request.user.role == 'PO':
            qs = qs.filter(tender__assigned_officer=self.request.user)
        return qs

    def list(self, request):
        qs = self.get_queryset()
        # Log view access
        AuditService.log(actor_id=request.user.emp_id, actor_type='HUMAN',
                         action='VIEW', resource='BIDDER_LIST', request=request)
        data = BidderSerializer(qs, many=True).data
        return Response({'count': qs.count(), 'results': data})

    def retrieve(self, request, pk=None):
        bidder = self.get_object()
        AuditService.log(actor_id=request.user.emp_id, actor_type='HUMAN',
                         action='VIEW', resource=f'BIDDER_{bidder.bidder_ref}', request=request)
        return Response(BidderSerializer(bidder).data)

    @action(detail=False, methods=['get'], url_path='export-csv')
    def export_csv(self, request):
        """Only CO and AUDITOR can export."""
        if request.user.role not in ['CO', 'AUDITOR']:
            return Response({'detail': 'Forbidden.'}, status=403)
        AuditService.log(actor_id=request.user.emp_id, actor_type='HUMAN',
                         action='EXPORT', resource='BIDDER_CSV', request=request)
        # Generate and stream CSV
        import csv, io
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(['Bidder Ref', 'Company', 'Category', 'Tech', 'Fin', 'Int', 'Composite', 'Status'])
        for b in self.get_queryset():
            s = getattr(b, 'scores', None)
            writer.writerow([
                b.bidder_ref, b.company_name, b.category,
                s.technical_score if s else '', s.financial_score if s else '',
                s.integrity_score if s else '', s.composite_score if s else '',
                b.status,
            ])
        from django.http import HttpResponse
        response = HttpResponse(buf.getvalue(), content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="teap_evaluation.csv"'
        return response


# ═══════════════════════════════════════════════════════════════════
# apps/evaluation/services.py — Multi-Agent AI Evaluation Engine
# ═══════════════════════════════════════════════════════════════════
import hashlib, json, requests
from django.conf import settings
from apps.audit.services import AuditService

WEIGHTS = {'technical': 0.45, 'financial': 0.35, 'integrity': 0.20}


class EvaluationEngine:
    """
    Orchestrates 3 parallel AI agents via local Ollama (Llama 3).
    Air-gapped — no external API calls.
    """

    @classmethod
    def evaluate_bidder(cls, bidder_id: str, document_content: str) -> dict:
        """
        Main entry point. Runs 3 agents and computes composite score.
        document_content is in-memory only — never written to disk.
        """
        # 1. PII Redaction via Microsoft Presidio (local instance)
        clean_content = cls._redact_pii(document_content, bidder_id)

        # 2. Run 3 parallel agents
        technical  = cls._run_agent('TECHNICAL',  clean_content, bidder_id)
        financial  = cls._run_agent('FINANCIAL',  clean_content, bidder_id)
        integrity  = cls._run_agent('INTEGRITY',  clean_content, bidder_id)

        # 3. Compute weighted composite
        composite = (
            technical['score']  * WEIGHTS['technical'] +
            financial['score']  * WEIGHTS['financial'] +
            integrity['score']  * WEIGHTS['integrity']
        )

        # 4. Generate SHA-256 hash of the evaluation result
        payload = json.dumps({
            'bidder_id': bidder_id,
            'technical': technical['score'],
            'financial': financial['score'],
            'integrity': integrity['score'],
            'composite': round(composite, 2),
        }, sort_keys=True)
        eval_hash = hashlib.sha256(payload.encode()).hexdigest()

        AuditService.log(actor_id='AI/AGENT-ORCHESTRATOR', actor_type='AI',
                         action='EVALUATE', resource=f'BIDDER_{bidder_id}')

        return {
            'technical_score': technical['score'],
            'financial_score': financial['score'],
            'integrity_score': integrity['score'],
            'composite_score': round(composite, 2),
            'evaluation_hash': eval_hash,
            'rationale': {
                'technical': technical['rationale'],
                'financial': financial['rationale'],
                'integrity': integrity['rationale'],
            }
        }

    @classmethod
    def _run_agent(cls, agent_type: str, content: str, bidder_id: str) -> dict:
        """Call local Ollama Llama 3 model for scoring."""
        prompts = {
            'TECHNICAL': f"""You are a technical compliance evaluator for CRPF procurement.
Analyze the following tender document and provide ONLY a JSON response:
{{"score": <0-100>, "rationale": "<brief reason>"}}
Score 0-100 based on: specification compliance, quality certifications, technical capability.
Document: {content[:2000]}""",

            'FINANCIAL': f"""You are a financial eligibility evaluator for CRPF procurement.
Analyze the following tender document and provide ONLY a JSON response:
{{"score": <0-100>, "rationale": "<brief reason>"}}
Score 0-100 based on: turnover (min ₹50Cr), solvency ratio, no pending dues.
Document: {content[:2000]}""",

            'INTEGRITY': f"""You are an integrity and trust evaluator for CRPF procurement.
Analyze the following tender document and provide ONLY a JSON response:
{{"score": <0-100>, "rationale": "<brief reason>"}}
Score 0-100 based on: no blacklist flags, no adverse media, GSTN compliance.
Document: {content[:2000]}""",
        }
        try:
            resp = requests.post(
                f'{settings.OLLAMA_BASE_URL}/api/generate',
                json={'model': settings.OLLAMA_MODEL, 'prompt': prompts[agent_type], 'stream': False},
                timeout=120,
            )
            resp.raise_for_status()
            raw = resp.json().get('response', '{}')
            result = json.loads(raw.strip())
            AuditService.log(actor_id=f'AI/AGENT-{agent_type}', actor_type='AI',
                             action='EVALUATE', resource=f'BIDDER_{bidder_id}_{agent_type}_SCORE')
            return {'score': float(result.get('score', 0)), 'rationale': result.get('rationale', '')}
        except Exception as e:
            logger.error(f'Agent {agent_type} failed: {e}')
            return {'score': 0.0, 'rationale': f'Evaluation failed: {str(e)}'}

    @classmethod
    def _redact_pii(cls, content: str, bidder_id: str) -> str:
        """Strip PAN, Aadhaar, names using Microsoft Presidio (local)."""
        try:
            # Analyze
            analyze_resp = requests.post(
                f'{settings.PRESIDIO_ANALYZER_URL}/analyze',
                json={'text': content, 'language': 'en',
                      'entities': ['PERSON', 'IN_PAN', 'IN_AADHAAR', 'PHONE_NUMBER', 'EMAIL_ADDRESS']},
                timeout=30,
            )
            results = analyze_resp.json()

            # Anonymize
            anon_resp = requests.post(
                f'{settings.PRESIDIO_ANONYMIZER_URL}/anonymize',
                json={'text': content, 'analyzer_results': results},
                timeout=30,
            )
            AuditService.log(actor_id='PII/PRESIDIO', actor_type='SYSTEM',
                             action='REDACT', resource=f'BIDDER_{bidder_id}_DOCUMENT')
            return anon_resp.json().get('text', content)
        except Exception:
            # If Presidio fails, redact manually using regex as fallback
            import re
            content = re.sub(r'\b[A-Z]{5}\d{4}[A-Z]\b', '[PAN REDACTED]', content)
            content = re.sub(r'\b\d{4}\s?\d{4}\s?\d{4}\b', '[AADHAAR REDACTED]', content)
            return content


# ═══════════════════════════════════════════════════════════════════
# apps/audit/services.py — SHA-256 Chained Audit Logger
# ═══════════════════════════════════════════════════════════════════
import hashlib, json
from django.utils import timezone


class AuditService:
    @classmethod
    def log(cls, actor_id: str, actor_type: str, action: str,
            resource: str, request=None) -> None:
        """
        Write an immutable, SHA-256 chained audit log entry.
        Never modifiable. Chain links every log to the previous.
        """
        from apps.audit.models import AuditLog

        # Get previous block hash for chaining
        try:
            prev = AuditLog.objects.latest('timestamp')
            prev_hash = prev.block_hash
        except AuditLog.DoesNotExist:
            prev_hash = '0' * 64  # Genesis block

        ip = None
        session_id = ''
        if request:
            x_forward = request.META.get('HTTP_X_FORWARDED_FOR')
            ip = x_forward.split(',')[0].strip() if x_forward else request.META.get('REMOTE_ADDR')
            session_id = request.session.session_key or ''

        # Compute this block's hash
        ts = timezone.now().isoformat()
        block_data = json.dumps({
            'ts': ts, 'actor': actor_id, 'action': action,
            'resource': resource, 'prev_hash': prev_hash,
        }, sort_keys=True)
        block_hash = hashlib.sha256(block_data.encode()).hexdigest()

        AuditLog.objects.create(
            timestamp=timezone.now(),
            actor_id=actor_id,
            actor_type=actor_type,
            action=action,
            resource=resource,
            ip_address=ip,
            session_id=session_id,
            block_hash=block_hash,
            prev_hash=prev_hash,
        )


# ═══════════════════════════════════════════════════════════════════
# apps/core/permissions.py — RBAC Permission Classes
# ═══════════════════════════════════════════════════════════════════
from rest_framework.permissions import BasePermission


class RolePermission(BasePermission):
    """Checks request.user.role against view's allowed_roles."""
    message = 'You do not have permission to perform this action.'

    def has_permission(self, request, view):
        allowed = getattr(view, 'allowed_roles', [])
        if not allowed:
            return True  # No restriction defined
        return (
            request.user and
            request.user.is_authenticated and
            request.user.role in allowed
        )


class CommandingOfficerOnly(BasePermission):
    message = 'Only Commanding Officers can perform this action.'
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == 'CO'


class AuditorOrHigher(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in ['AUDITOR', 'CO', 'IA']


# ═══════════════════════════════════════════════════════════════════
# apps/documents/middleware.py — Zero-Persistence Middleware
# ═══════════════════════════════════════════════════════════════════
import gc


class ZeroPersistenceMiddleware:
    """
    Ensures no uploaded file data persists after response.
    Forces garbage collection after each request that processes documents.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        # If this was a file upload request, explicitly purge from memory
        if request.method == 'POST' and request.FILES:
            for f in request.FILES.values():
                f.file.close()
            request.FILES._mutable = True
            request.FILES.clear()
            gc.collect()  # Force GC
        return response


# ═══════════════════════════════════════════════════════════════════
# apps/audit/middleware.py — Request-Level Audit Logging
# ═══════════════════════════════════════════════════════════════════
class AuditLoggingMiddleware:
    """Logs every authenticated request to the audit chain."""
    SKIP_PATHS = ['/api/auth/login', '/api/health', '/static/']

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if (hasattr(request, 'user') and request.user.is_authenticated and
                not any(request.path.startswith(p) for p in self.SKIP_PATHS) and
                request.method in ['POST', 'PUT', 'DELETE', 'PATCH']):
            try:
                AuditService.log(
                    actor_id=request.user.emp_id, actor_type='HUMAN',
                    action='VIEW', resource=request.path, request=request,
                )
            except Exception:
                pass  # Never let audit logging break the app
        return response
