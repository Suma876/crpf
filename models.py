# apps/authentication/models.py — Custom User with RBAC
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
import uuid


class TeapUserManager(BaseUserManager):
    def create_user(self, emp_id, password, **extra):
        if not emp_id:
            raise ValueError('Employee ID is required')
        user = self.model(emp_id=emp_id, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user


class TeapUser(AbstractBaseUser, PermissionsMixin):
    """Custom user — CRPF personnel only. No email-based auth."""

    class Role(models.TextChoices):
        PROCUREMENT_OFFICER = 'PO', 'Procurement Officer'
        AUDITOR             = 'AUDITOR', 'Auditor'
        COMMANDING_OFFICER  = 'CO', 'Commanding Officer'
        INTERNAL_AFFAIRS    = 'IA', 'Internal Affairs'

    id          = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    emp_id      = models.CharField(max_length=20, unique=True)
    name        = models.CharField(max_length=100)
    rank        = models.CharField(max_length=50, blank=True)
    role        = models.CharField(max_length=10, choices=Role.choices, default=Role.PROCUREMENT_OFFICER)
    is_active   = models.BooleanField(default=True)
    is_staff    = models.BooleanField(default=False)
    created_at  = models.DateTimeField(auto_now_add=True)
    last_login  = models.DateTimeField(null=True, blank=True)
    # Security
    failed_attempts = models.IntegerField(default=0)
    locked_until    = models.DateTimeField(null=True, blank=True)

    USERNAME_FIELD = 'emp_id'
    REQUIRED_FIELDS = ['name', 'role']
    objects = TeapUserManager()

    class Meta:
        db_table = 'teap_users'

    def __str__(self):
        return f'{self.emp_id} ({self.role})'


# ─── apps/bidders/models.py ──────────────────────────────────────────────────
from django.db import models
import uuid


class Tender(models.Model):
    id          = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tender_no   = models.CharField(max_length=50, unique=True)
    title       = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    status      = models.CharField(max_length=20, choices=[
        ('OPEN', 'Open'),
        ('EVALUATION', 'Under Evaluation'),
        ('CLOSED', 'Closed'),
        ('AWARDED', 'Awarded'),
    ], default='OPEN')
    created_at  = models.DateTimeField(auto_now_add=True)
    deadline    = models.DateTimeField()

    class Meta:
        db_table = 'tenders'


class Bidder(models.Model):
    class Status(models.TextChoices):
        PASS        = 'PASS', 'Compliant'
        REVIEW      = 'REVIEW', 'Under Review'
        FAIL        = 'FAIL', 'Non-Compliant'
        BLACKLISTED = 'BLACKLISTED', 'Blacklisted'

    id              = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tender          = models.ForeignKey(Tender, on_delete=models.CASCADE, related_name='bidders')
    bidder_ref      = models.CharField(max_length=10, unique=True)  # e.g. B001
    company_name    = models.CharField(max_length=200)
    category        = models.CharField(max_length=100)
    make_in_india   = models.BooleanField(default=False)
    gstn_verified   = models.BooleanField(default=False)
    dpiit_certified = models.BooleanField(default=False)
    status          = models.CharField(max_length=15, choices=Status.choices, default=Status.REVIEW)
    created_at      = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'bidders'

    def __str__(self):
        return f'{self.bidder_ref} — {self.company_name}'


class EvaluationScore(models.Model):
    """Immutable — scores are written once by AI agents."""
    id                  = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    bidder              = models.OneToOneField(Bidder, on_delete=models.CASCADE, related_name='scores')
    technical_score     = models.DecimalField(max_digits=5, decimal_places=2)  # 45% weight
    financial_score     = models.DecimalField(max_digits=5, decimal_places=2)  # 35% weight
    integrity_score     = models.DecimalField(max_digits=5, decimal_places=2)  # 20% weight
    composite_score     = models.DecimalField(max_digits=5, decimal_places=2)
    evaluated_at        = models.DateTimeField(auto_now_add=True)
    evaluation_hash     = models.CharField(max_length=64, unique=True)  # SHA-256
    ai_model_version    = models.CharField(max_length=50)

    class Meta:
        db_table = 'evaluation_scores'

    def save(self, *args, **kwargs):
        # Compute composite score automatically
        self.composite_score = (
            float(self.technical_score) * 0.45 +
            float(self.financial_score) * 0.35 +
            float(self.integrity_score) * 0.20
        )
        super().save(*args, **kwargs)


# ─── apps/audit/models.py ────────────────────────────────────────────────────
from django.db import models
import uuid


class AuditLog(models.Model):
    """SHA-256 chained immutable audit log. Never update, never delete."""

    class ActionType(models.TextChoices):
        LOGIN    = 'LOGIN', 'Login'
        LOGOUT   = 'LOGOUT', 'Logout'
        UPLOAD   = 'UPLOAD', 'Document Upload'
        EVALUATE = 'EVALUATE', 'AI Evaluation'
        VIEW     = 'VIEW', 'Record View'
        EXPORT   = 'EXPORT', 'Data Export'
        REDACT   = 'REDACT', 'PII Redaction'
        FLAG     = 'FLAG', 'Bidder Flagged'
        APPROVE  = 'APPROVE', 'Final Approval'
        TAMPER   = 'TAMPER', 'Tamper Detected'

    id              = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    timestamp       = models.DateTimeField(auto_now_add=True)
    actor_id        = models.CharField(max_length=50)        # emp_id or AI agent name
    actor_type      = models.CharField(max_length=20)        # HUMAN | AI | SYSTEM
    action          = models.CharField(max_length=15, choices=ActionType.choices)
    resource        = models.CharField(max_length=200)
    ip_address      = models.GenericIPAddressField(null=True)
    session_id      = models.CharField(max_length=100, blank=True)
    # SHA-256 chain fields
    block_hash      = models.CharField(max_length=64, unique=True)   # SHA-256 of this log
    prev_hash       = models.CharField(max_length=64)                 # Previous block's hash
    chain_valid     = models.BooleanField(default=True)

    class Meta:
        db_table = 'audit_logs'
        ordering = ['-timestamp']
        # Prevent any update or delete
        default_permissions = ('add',)

    def save(self, *args, **kwargs):
        if self.pk:
            raise PermissionError('Audit logs are immutable — no updates allowed.')
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionError('Audit logs cannot be deleted.')
