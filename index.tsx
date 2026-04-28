// CRPF TEAP - Tender Evaluation & Audit Portal
// Frontend: Next.js + Chakra UI + Plotly
// Security: RBAC, JWT, CSP headers, input sanitization

import { useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';

export default function LoginPage() {
  const [empId, setEmpId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emp_id: empId, password }),
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Login failed');
      // Store role for sidebar rendering (token stored in httpOnly cookie by server)
      sessionStorage.setItem('role', data.role);
      sessionStorage.setItem('name', data.name);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Head>
        <title>TEAP Login | CRPF Procurement Portal</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <div className="login-root">
        {/* GOI Top Bar */}
        <div className="goi-topbar">
          <span>भारत सरकार | Government of India</span>
          <div className="goi-links">
            <a href="#">Screen Reader Access</a>
            <a href="#">Sitemap</a>
            <a href="#">Skip to Main Content</a>
          </div>
        </div>

        {/* Main Header */}
        <header className="main-header">
          <div className="header-left">
            <div className="emblem-placeholder">
              <div className="emblem-circle">🛡️</div>
            </div>
            <div className="dept-name">
              <div className="dept-en">Central Reserve Police Force</div>
              <div className="dept-hi">केन्द्रीय रिजर्व पुलिस बल</div>
              <div className="dept-sub">Tender Evaluation &amp; Audit Portal (TEAP)</div>
            </div>
          </div>
          <div className="header-right">
            <div className="accessibility-controls">
              <button className="acc-btn" aria-label="Increase font size">A+</button>
              <button className="acc-btn" aria-label="Default font size">A</button>
              <button className="acc-btn" aria-label="Decrease font size">A-</button>
            </div>
            <select className="lang-select" aria-label="Language selector">
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
            </select>
          </div>
        </header>

        {/* Login Form */}
        <main className="login-main" id="main-content">
          <div className="login-card">
            <div className="login-card-header">
              <h1>Secure Login</h1>
              <p>Authorized Personnel Only — NIC Secure Network</p>
            </div>
            <form onSubmit={handleLogin} noValidate>
              <div className="form-group">
                <label htmlFor="empId">Employee ID / Service Number</label>
                <input
                  id="empId"
                  type="text"
                  value={empId}
                  onChange={e => setEmpId(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                  maxLength={20}
                  autoComplete="username"
                  required
                  placeholder="e.g. CRPF12345"
                />
              </div>
              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  maxLength={128}
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                />
              </div>
              {error && (
                <div className="error-banner" role="alert">
                  ⚠ {error}
                </div>
              )}
              <button type="submit" className="login-btn" disabled={loading}>
                {loading ? 'Authenticating...' : 'Login to Portal'}
              </button>
            </form>
            <div className="login-footer-note">
              <p>🔒 This portal operates on an Air-Gapped NIC Secure Network.</p>
              <p>All sessions are logged and audited under SHA-256 chain.</p>
            </div>
          </div>
        </main>

        <footer className="site-footer">
          <span>© 2025 CRPF — Ministry of Home Affairs, Government of India</span>
          <span>Last Updated: April 2025 | Version 1.0.0</span>
        </footer>
      </div>

      <style jsx global>{`
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Times New Roman', Georgia, serif; background: #F0F2F5; color: #1A1A1A; }
        a { color: #1A3A6B; text-decoration: underline; }

        .goi-topbar {
          background: #1A3A6B; color: #fff; font-size: 12px;
          padding: 4px 16px; display: flex; justify-content: space-between; align-items: center;
        }
        .goi-links { display: flex; gap: 16px; }
        .goi-links a { color: #CBD5E1; font-size: 11px; }

        .main-header {
          background: #fff; border-bottom: 1px solid #D1D5DB;
          padding: 12px 24px; display: flex; justify-content: space-between; align-items: center;
        }
        .header-left { display: flex; align-items: center; gap: 16px; }
        .emblem-circle { width: 64px; height: 64px; border-radius: 50%; background: #1A3A6B; display: flex; align-items: center; justify-content: center; font-size: 28px; }
        .dept-en { font-size: 18px; font-weight: 700; color: #1A3A6B; }
        .dept-hi { font-size: 15px; color: #1A3A6B; }
        .dept-sub { font-size: 12px; color: #6B7280; margin-top: 2px; }
        .header-right { display: flex; align-items: center; gap: 12px; }
        .accessibility-controls { display: flex; gap: 4px; }
        .acc-btn {
          background: #F3F4F6; border: 1px solid #D1D5DB; padding: 4px 8px;
          font-size: 12px; cursor: pointer; border-radius: 2px;
        }
        .acc-btn:hover { background: #E5E7EB; }
        .lang-select {
          border: 1px solid #D1D5DB; padding: 4px 8px; font-size: 12px;
          border-radius: 2px; background: #fff;
        }

        .login-main {
          display: flex; align-items: center; justify-content: center;
          min-height: calc(100vh - 200px); padding: 32px 16px;
        }
        .login-card {
          background: #fff; border: 1px solid #D1D5DB; width: 100%; max-width: 440px;
          border-radius: 2px; overflow: hidden;
        }
        .login-card-header {
          background: #1A3A6B; color: #fff; padding: 20px 28px;
        }
        .login-card-header h1 { font-size: 20px; font-weight: 700; }
        .login-card-header p { font-size: 12px; color: #CBD5E1; margin-top: 4px; }

        form { padding: 28px; }
        .form-group { margin-bottom: 20px; }
        .form-group label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; color: #374151; }
        .form-group input {
          width: 100%; border: 1px solid #D1D5DB; padding: 9px 12px;
          font-size: 14px; border-radius: 2px; outline: none;
        }
        .form-group input:focus { border-color: #1A3A6B; box-shadow: 0 0 0 2px rgba(26,58,107,0.15); }

        .error-banner {
          background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B;
          padding: 10px 12px; font-size: 13px; margin-bottom: 16px; border-radius: 2px;
        }
        .login-btn {
          width: 100%; background: #1A3A6B; color: #fff; border: none;
          padding: 11px; font-size: 14px; font-weight: 600; cursor: pointer;
          border-radius: 2px; letter-spacing: 0.3px;
        }
        .login-btn:hover:not(:disabled) { background: #15305A; }
        .login-btn:disabled { opacity: 0.6; cursor: not-allowed; }

        .login-footer-note {
          background: #F9FAFB; border-top: 1px solid #E5E7EB;
          padding: 14px 28px; font-size: 11px; color: #6B7280;
        }
        .login-footer-note p { margin-bottom: 4px; }

        .site-footer {
          background: #1A3A6B; color: #CBD5E1; font-size: 11px;
          padding: 10px 24px; display: flex; justify-content: space-between;
          position: fixed; bottom: 0; width: 100%;
        }
      `}</style>
    </>
  );
}
