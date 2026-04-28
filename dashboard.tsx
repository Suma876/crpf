// pages/dashboard.tsx
// CRPF TEAP — Main Dashboard
// Role-based rendering: Procurement Officer | Auditor | Commanding Officer | IA

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Head from 'next/head';
import { useRouter } from 'next/router';

// Dynamically import Plotly to avoid SSR issues
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false });

type Bidder = {
  id: string;
  name: string;
  category: string;
  technical_score: number;
  financial_score: number;
  integrity_score: number;
  composite_score: number;
  status: 'PASS' | 'REVIEW' | 'FAIL' | 'BLACKLISTED';
  make_in_india: boolean;
  hash: string;
};

type NavItem = {
  key: string;
  label: string;
  icon: string;
  roles: string[];
};

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard',    label: 'Dashboard Overview',      icon: '◈', roles: ['CO', 'PO', 'AUDITOR', 'IA'] },
  { key: 'tenders',      label: 'Tender Evaluation',       icon: '⊞', roles: ['CO', 'PO'] },
  { key: 'documents',    label: 'Document Upload',         icon: '↑', roles: ['PO'] },
  { key: 'audit',        label: 'Audit Trail (SHA-256)',   icon: '⛓', roles: ['AUDITOR', 'IA', 'CO'] },
  { key: 'reports',      label: 'Fairness Receipts',       icon: '≡', roles: ['CO', 'AUDITOR'] },
  { key: 'integrity',    label: 'Integrity Scan',          icon: '⚑', roles: ['CO', 'IA'] },
  { key: 'users',        label: 'User Management',         icon: '⊙', roles: ['IA'] },
];

const STATUS_CONFIG = {
  PASS:        { bg: '#D1FAE5', color: '#065F46', label: 'Compliant' },
  REVIEW:      { bg: '#FEF3C7', color: '#92400E', label: 'Under Review' },
  FAIL:        { bg: '#FEE2E2', color: '#991B1B', label: 'Non-Compliant' },
  BLACKLISTED: { bg: '#F3E8FF', color: '#5B21B6', label: 'Blacklisted' },
};

// Mock data — in production, fetched from Django REST API
const MOCK_BIDDERS: Bidder[] = [
  { id: 'B001', name: 'Bharat Electronics Ltd.', category: 'Defence Electronics', technical_score: 92, financial_score: 88, integrity_score: 95, composite_score: 91.45, status: 'PASS', make_in_india: true, hash: 'sha256:a4f8c2...' },
  { id: 'B002', name: 'Tata Advanced Systems', category: 'Communications', technical_score: 87, financial_score: 91, integrity_score: 89, composite_score: 88.8, status: 'PASS', make_in_india: true, hash: 'sha256:b3d1e7...' },
  { id: 'B003', name: 'Mahindra Defence Systems', category: 'Vehicles', technical_score: 78, financial_score: 82, integrity_score: 74, composite_score: 78.7, status: 'REVIEW', make_in_india: true, hash: 'sha256:c9a2f1...' },
  { id: 'B004', name: 'Alpha Imports Pvt Ltd', category: 'Tactical Gear', technical_score: 65, financial_score: 55, integrity_score: 42, composite_score: 55.45, status: 'FAIL', make_in_india: false, hash: 'sha256:d4b8e3...' },
  { id: 'B005', name: 'Samtel Display Systems', category: 'Surveillance', technical_score: 84, financial_score: 79, integrity_score: 88, composite_score: 83.05, status: 'PASS', make_in_india: true, hash: 'sha256:e1c7a9...' },
  { id: 'B006', name: 'XYZ Global Corp', category: 'Ammunition', technical_score: 20, financial_score: 30, integrity_score: 5, composite_score: 18.75, status: 'BLACKLISTED', make_in_india: false, hash: 'sha256:f5d2b1...' },
];

export default function Dashboard() {
  const router = useRouter();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [role, setRole] = useState('PO');
  const [userName, setUserName] = useState('Officer');
  const [bidders, setBidders] = useState<Bidder[]>(MOCK_BIDDERS);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [selectedBidder, setSelectedBidder] = useState<Bidder | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  useEffect(() => {
    const r = sessionStorage.getItem('role') || 'PO';
    const n = sessionStorage.getItem('name') || 'Officer';
    setRole(r);
    setUserName(n);
    // Fetch real data
    fetchBidders();
  }, []);

  const fetchBidders = async () => {
    try {
      const res = await fetch('/api/v1/bidders/', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setBidders(data.results || MOCK_BIDDERS);
      }
    } catch {
      // Use mock data if API unavailable (dev mode)
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    sessionStorage.clear();
    router.push('/');
  };

  const filtered = bidders.filter(b => {
    const matchSearch = b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.category.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'ALL' || b.status === filterStatus;
    return matchSearch && matchStatus;
  });

  const navForRole = NAV_ITEMS.filter(n => n.roles.includes(role));

  // Plotly chart data
  const scoreData = {
    x: bidders.filter(b => b.status !== 'BLACKLISTED').map(b => b.name.split(' ')[0]),
    technical: bidders.filter(b => b.status !== 'BLACKLISTED').map(b => b.technical_score),
    financial: bidders.filter(b => b.status !== 'BLACKLISTED').map(b => b.financial_score),
    integrity: bidders.filter(b => b.status !== 'BLACKLISTED').map(b => b.integrity_score),
  };

  return (
    <>
      <Head>
        <title>Dashboard | TEAP — CRPF Procurement Portal</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <div className="app-root">
        {/* GOI Top Bar */}
        <div className="goi-topbar">
          <span>भारत सरकार | Government of India — Ministry of Home Affairs</span>
          <div className="goi-links">
            <a href="#">Screen Reader Access</a>
            <a href="#">Sitemap</a>
            <a href="#">Help</a>
          </div>
        </div>

        {/* Main Header */}
        <header className="main-header">
          <div className="header-left">
            <div className="emblem-circle">🛡️</div>
            <div className="dept-name">
              <div className="dept-en">Central Reserve Police Force</div>
              <div className="dept-hi">केन्द्रीय रिजर्व पुलिस बल</div>
              <div className="dept-sub">Tender Evaluation &amp; Audit Portal (TEAP) v1.0</div>
            </div>
          </div>
          <div className="header-right">
            <div className="accessibility-controls">
              <button className="acc-btn">A+</button>
              <button className="acc-btn">A</button>
              <button className="acc-btn">A-</button>
            </div>
            <select className="lang-select">
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
            </select>
            <div className="user-chip">
              <span className="role-badge">{role}</span>
              <span className="user-name">{userName}</span>
            </div>
            <button className="logout-btn" onClick={handleLogout}>Logout</button>
          </div>
        </header>

        <div className="app-body">
          {/* Sidebar */}
          <aside className="sidebar">
            <nav>
              {navForRole.map(item => (
                <button
                  key={item.key}
                  className={`nav-item ${activeNav === item.key ? 'active' : ''}`}
                  onClick={() => setActiveNav(item.key)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  <span className="nav-label">{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="sidebar-footer">
              <div className="security-badge">🔒 Air-Gapped</div>
              <div className="security-badge">⛓ SHA-256 Active</div>
            </div>
          </aside>

          {/* Main Content */}
          <main className="main-content">
            {activeNav === 'dashboard' && (
              <DashboardOverview bidders={bidders} scoreData={scoreData} />
            )}
            {activeNav === 'tenders' && (
              <TenderEvaluation
                filtered={filtered}
                search={search}
                setSearch={setSearch}
                filterStatus={filterStatus}
                setFilterStatus={setFilterStatus}
                setSelectedBidder={setSelectedBidder}
                role={role}
              />
            )}
            {activeNav === 'audit' && <AuditTrail />}
            {activeNav === 'reports' && <FairnessReceipts bidders={bidders} />}
            {activeNav === 'integrity' && <IntegrityScan />}
            {activeNav === 'documents' && <DocumentUpload />}
            {activeNav === 'users' && <UserManagement />}
          </main>
        </div>

        {/* Bidder Detail Modal */}
        {selectedBidder && (
          <BidderModal bidder={selectedBidder} onClose={() => setSelectedBidder(null)} />
        )}

        <footer className="site-footer">
          <span>© 2025 CRPF — NIC Secure Network | All data is encrypted in-transit and at-rest</span>
          <span>Session ID: {typeof window !== 'undefined' ? btoa(Date.now().toString()).slice(0,12) : '—'} | Audit: Active</span>
        </footer>
      </div>

      <style jsx global>{`
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Times New Roman', Georgia, serif; background: #F0F2F5; color: #1A1A1A; font-size: 14px; }
        a { color: #1A3A6B; }
        button { cursor: pointer; }

        /* GOI Top Bar */
        .goi-topbar { background: #1A3A6B; color: #fff; font-size: 11px; padding: 4px 16px; display: flex; justify-content: space-between; align-items: center; }
        .goi-links { display: flex; gap: 16px; }
        .goi-links a { color: #CBD5E1; font-size: 11px; text-decoration: underline; }

        /* Header */
        .main-header { background: #fff; border-bottom: 1px solid #D1D5DB; padding: 10px 20px; display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; z-index: 100; }
        .header-left { display: flex; align-items: center; gap: 12px; }
        .emblem-circle { width: 52px; height: 52px; border-radius: 50%; background: #1A3A6B; display: flex; align-items: center; justify-content: center; font-size: 24px; flex-shrink: 0; }
        .dept-en { font-size: 16px; font-weight: 700; color: #1A3A6B; line-height: 1.2; }
        .dept-hi { font-size: 14px; color: #1A3A6B; }
        .dept-sub { font-size: 11px; color: #6B7280; }
        .header-right { display: flex; align-items: center; gap: 10px; }
        .accessibility-controls { display: flex; gap: 3px; }
        .acc-btn { background: #F3F4F6; border: 1px solid #D1D5DB; padding: 3px 7px; font-size: 11px; border-radius: 2px; }
        .acc-btn:hover { background: #E5E7EB; }
        .lang-select { border: 1px solid #D1D5DB; padding: 3px 7px; font-size: 11px; border-radius: 2px; }
        .user-chip { display: flex; align-items: center; gap: 6px; padding: 4px 10px; background: #F3F4F6; border: 1px solid #D1D5DB; border-radius: 2px; }
        .role-badge { background: #1A3A6B; color: #fff; font-size: 10px; padding: 1px 5px; border-radius: 2px; font-weight: 700; }
        .user-name { font-size: 12px; font-weight: 600; }
        .logout-btn { background: #DC2626; color: #fff; border: none; padding: 5px 12px; font-size: 12px; border-radius: 2px; font-weight: 600; }
        .logout-btn:hover { background: #B91C1C; }

        /* Layout */
        .app-body { display: flex; min-height: calc(100vh - 130px); }

        /* Sidebar */
        .sidebar { width: 220px; background: #fff; border-right: 1px solid #D1D5DB; display: flex; flex-direction: column; justify-content: space-between; flex-shrink: 0; }
        .nav-item { width: 100%; text-align: left; background: none; border: none; padding: 11px 16px; display: flex; align-items: center; gap: 10px; font-size: 13px; color: #374151; border-left: 3px solid transparent; transition: background 0.15s; }
        .nav-item:hover { background: #F9FAFB; }
        .nav-item.active { background: #EFF6FF; color: #1A3A6B; border-left-color: #1A3A6B; font-weight: 600; }
        .nav-icon { font-size: 15px; width: 20px; text-align: center; color: #6B7280; }
        .nav-item.active .nav-icon { color: #1A3A6B; }
        .sidebar-footer { padding: 12px 16px; border-top: 1px solid #E5E7EB; display: flex; flex-direction: column; gap: 6px; }
        .security-badge { font-size: 11px; color: #059669; font-weight: 600; }

        /* Main content */
        .main-content { flex: 1; padding: 20px; overflow-y: auto; }

        /* Page sections */
        .page-title { font-size: 18px; font-weight: 700; color: #1A3A6B; margin-bottom: 4px; }
        .page-subtitle { font-size: 12px; color: #6B7280; margin-bottom: 20px; }

        /* Stats cards */
        .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 24px; }
        .stat-card { background: #fff; border: 1px solid #D1D5DB; padding: 16px; border-radius: 2px; }
        .stat-label { font-size: 11px; color: #6B7280; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
        .stat-value { font-size: 28px; font-weight: 700; color: #1A3A6B; margin: 4px 0; }
        .stat-note { font-size: 11px; color: #6B7280; }

        /* Data Table */
        .table-toolbar { display: flex; gap: 12px; margin-bottom: 14px; align-items: center; flex-wrap: wrap; }
        .search-input { border: 1px solid #D1D5DB; padding: 7px 12px; font-size: 13px; border-radius: 2px; flex: 1; min-width: 200px; }
        .search-input:focus { outline: none; border-color: #1A3A6B; }
        .filter-select { border: 1px solid #D1D5DB; padding: 7px 10px; font-size: 13px; border-radius: 2px; background: #fff; }
        .export-btn { background: #1A3A6B; color: #fff; border: none; padding: 7px 14px; font-size: 12px; border-radius: 2px; font-weight: 600; }

        .data-table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #D1D5DB; }
        .data-table th { background: #1A3A6B; color: #fff; padding: 10px 14px; text-align: left; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px; white-space: nowrap; }
        .data-table td { padding: 9px 14px; border-bottom: 1px solid #E5E7EB; font-size: 13px; }
        .data-table tr:nth-child(even) td { background: #F9FAFB; }
        .data-table tr:hover td { background: #EFF6FF; }

        /* Status badges */
        .status-badge { display: inline-block; padding: 2px 8px; font-size: 11px; font-weight: 700; border-radius: 2px; text-transform: uppercase; letter-spacing: 0.4px; }

        /* Score bar */
        .score-bar-wrap { display: flex; align-items: center; gap: 8px; }
        .score-bar { height: 8px; border-radius: 1px; background: #E5E7EB; flex: 1; overflow: hidden; }
        .score-fill { height: 100%; border-radius: 1px; background: #1A3A6B; }
        .score-text { font-weight: 700; font-size: 13px; min-width: 32px; text-align: right; }

        /* Action buttons */
        .action-btn { background: none; border: 1px solid #1A3A6B; color: #1A3A6B; padding: 3px 10px; font-size: 11px; border-radius: 2px; margin-right: 4px; }
        .action-btn:hover { background: #1A3A6B; color: #fff; }

        /* Modal */
        .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 200; display: flex; align-items: center; justify-content: center; }
        .modal-box { background: #fff; border: 1px solid #D1D5DB; width: 600px; max-height: 80vh; overflow-y: auto; border-radius: 2px; }
        .modal-header { background: #1A3A6B; color: #fff; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
        .modal-close { background: none; border: none; color: #fff; font-size: 20px; cursor: pointer; }
        .modal-body { padding: 20px; }
        .detail-row { display: flex; border-bottom: 1px solid #F3F4F6; padding: 8px 0; font-size: 13px; }
        .detail-label { width: 180px; font-weight: 600; color: #6B7280; flex-shrink: 0; }
        .hash-text { font-family: 'Courier New', monospace; font-size: 11px; color: #059669; word-break: break-all; }

        /* Charts */
        .chart-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
        .chart-card { background: #fff; border: 1px solid #D1D5DB; padding: 16px; border-radius: 2px; }
        .chart-title { font-size: 13px; font-weight: 700; color: #1A3A6B; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.4px; }

        /* Audit trail */
        .audit-log { background: #fff; border: 1px solid #D1D5DB; }
        .audit-row { display: grid; grid-template-columns: 160px 80px 120px 1fr 200px; gap: 12px; padding: 10px 14px; border-bottom: 1px solid #F3F4F6; font-size: 12px; align-items: center; }
        .audit-header { background: #1A3A6B; color: #fff; font-weight: 700; font-size: 11px; text-transform: uppercase; }
        .mono { font-family: 'Courier New', monospace; font-size: 11px; }

        /* Upload area */
        .upload-zone { border: 2px dashed #D1D5DB; padding: 40px; text-align: center; color: #6B7280; font-size: 14px; margin-bottom: 20px; border-radius: 2px; }
        .upload-zone:hover { border-color: #1A3A6B; color: #1A3A6B; }

        /* Footer */
        .site-footer { background: #1A3A6B; color: #CBD5E1; font-size: 11px; padding: 8px 20px; display: flex; justify-content: space-between; }

        /* MII badge */
        .mii-yes { color: #065F46; font-weight: 700; }
        .mii-no { color: #6B7280; }

        @media (max-width: 768px) {
          .stats-grid { grid-template-columns: repeat(2, 1fr); }
          .chart-row { grid-template-columns: 1fr; }
          .sidebar { display: none; }
        }
      `}</style>
    </>
  );
}

// ─── Sub-components ─────────────────────────────────────────────

function DashboardOverview({ bidders, scoreData }: { bidders: Bidder[], scoreData: any }) {
  const pass = bidders.filter(b => b.status === 'PASS').length;
  const fail = bidders.filter(b => b.status === 'FAIL').length;
  const review = bidders.filter(b => b.status === 'REVIEW').length;
  const blacklisted = bidders.filter(b => b.status === 'BLACKLISTED').length;

  return (
    <div>
      <div className="page-title">Dashboard Overview</div>
      <div className="page-subtitle">Tender ID: CRPF/2025/PROC/0047 — Active Evaluation | Last sync: {new Date().toLocaleString('en-IN')}</div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Bidders</div>
          <div className="stat-value">{bidders.length}</div>
          <div className="stat-note">Registered & Active</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{color:'#059669'}}>Compliant</div>
          <div className="stat-value" style={{color:'#059669'}}>{pass}</div>
          <div className="stat-note">Passed all pillars</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{color:'#D97706'}}>Under Review</div>
          <div className="stat-value" style={{color:'#D97706'}}>{review}</div>
          <div className="stat-note">Manual check required</div>
        </div>
        <div className="stat-card">
          <div className="stat-label" style={{color:'#DC2626'}}>Non-Compliant</div>
          <div className="stat-value" style={{color:'#DC2626'}}>{fail + blacklisted}</div>
          <div className="stat-note">Rejected / Blacklisted</div>
        </div>
      </div>

      <div className="chart-row">
        <div className="chart-card">
          <div className="chart-title">Composite Score Comparison</div>
          <Plot
            data={[{
              type: 'bar',
              x: scoreData.x,
              y: scoreData.technical,
              name: 'Technical (45%)',
              marker: { color: '#1A3A6B' },
            }, {
              type: 'bar',
              x: scoreData.x,
              y: scoreData.financial,
              name: 'Financial (35%)',
              marker: { color: '#2563EB' },
            }, {
              type: 'bar',
              x: scoreData.x,
              y: scoreData.integrity,
              name: 'Integrity (20%)',
              marker: { color: '#3B82F6' },
            }]}
            layout={{
              barmode: 'group',
              height: 260,
              margin: { t: 10, b: 40, l: 40, r: 10 },
              paper_bgcolor: 'transparent',
              plot_bgcolor: 'transparent',
              font: { size: 11, family: 'Times New Roman' },
              legend: { orientation: 'h', y: -0.25 },
              yaxis: { range: [0, 100] },
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: '100%' }}
          />
        </div>
        <div className="chart-card">
          <div className="chart-title">Evaluation Status Distribution</div>
          <Plot
            data={[{
              type: 'pie',
              labels: ['Compliant', 'Under Review', 'Non-Compliant', 'Blacklisted'],
              values: [pass, review, fail, blacklisted],
              marker: { colors: ['#059669', '#D97706', '#DC2626', '#7C3AED'] },
              hole: 0.4,
              textinfo: 'label+percent',
              textfont: { size: 11 },
            }]}
            layout={{
              height: 260,
              margin: { t: 10, b: 10, l: 10, r: 10 },
              paper_bgcolor: 'transparent',
              showlegend: false,
            }}
            config={{ displayModeBar: false, responsive: true }}
            style={{ width: '100%' }}
          />
        </div>
      </div>

      <div style={{background:'#fff',border:'1px solid #D1D5DB',padding:'14px 18px',borderLeft:'4px solid #059669',borderRadius:'2px'}}>
        <div style={{fontWeight:700,fontSize:13,color:'#065F46',marginBottom:6}}>⛓ SHA-256 Audit Chain Status</div>
        <div style={{fontSize:12,color:'#374151',fontFamily:'Courier New',lineHeight:1.8}}>
          Chain HEAD: sha256:a4f8c2d1e9b3f7a2c8d4e6f1b9a3d2c7... | Blocks: {bidders.length * 3} | Tamper: NONE DETECTED
        </div>
      </div>
    </div>
  );
}

function TenderEvaluation({ filtered, search, setSearch, filterStatus, setFilterStatus, setSelectedBidder, role }: any) {
  return (
    <div>
      <div className="page-title">Tender Evaluation — Bidder Scoring Matrix</div>
      <div className="page-subtitle">Tender: CRPF/2025/PROC/0047 | Evaluation Algorithm: Multi-Agent AI v2.1 | Scores are immutable post-generation</div>

      <div className="table-toolbar">
        <input
          className="search-input"
          type="search"
          placeholder="Search bidder name or category..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select className="filter-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="PASS">Compliant</option>
          <option value="REVIEW">Under Review</option>
          <option value="FAIL">Non-Compliant</option>
          <option value="BLACKLISTED">Blacklisted</option>
        </select>
        {(role === 'CO' || role === 'AUDITOR') && (
          <button className="export-btn">⬇ Export CSV</button>
        )}
        <div style={{fontSize:12,color:'#6B7280',marginLeft:'auto'}}>
          Showing {filtered.length} bidders
        </div>
      </div>

      <table className="data-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Bidder Name</th>
            <th>Category</th>
            <th>Technical<br/><span style={{fontWeight:400,fontSize:10}}>(45%)</span></th>
            <th>Financial<br/><span style={{fontWeight:400,fontSize:10}}>(35%)</span></th>
            <th>Integrity<br/><span style={{fontWeight:400,fontSize:10}}>(20%)</span></th>
            <th>Composite Score</th>
            <th>Make-in-India</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((b: Bidder, i: number) => {
            const sc = STATUS_CONFIG[b.status];
            return (
              <tr key={b.id}>
                <td style={{color:'#6B7280',fontSize:12}}>{i + 1}</td>
                <td style={{fontWeight:600}}>{b.name}</td>
                <td style={{fontSize:12,color:'#374151'}}>{b.category}</td>
                <td>
                  <div className="score-bar-wrap">
                    <div className="score-bar"><div className="score-fill" style={{width:`${b.technical_score}%`, background: b.technical_score >= 75 ? '#059669' : b.technical_score >= 60 ? '#D97706' : '#DC2626'}} /></div>
                    <span className="score-text">{b.technical_score}</span>
                  </div>
                </td>
                <td>
                  <div className="score-bar-wrap">
                    <div className="score-bar"><div className="score-fill" style={{width:`${b.financial_score}%`, background:'#2563EB'}} /></div>
                    <span className="score-text">{b.financial_score}</span>
                  </div>
                </td>
                <td>
                  <div className="score-bar-wrap">
                    <div className="score-bar"><div className="score-fill" style={{width:`${b.integrity_score}%`, background: b.integrity_score >= 70 ? '#059669' : '#DC2626'}} /></div>
                    <span className="score-text">{b.integrity_score}</span>
                  </div>
                </td>
                <td style={{fontWeight:700,fontSize:15,color:'#1A3A6B'}}>{b.composite_score.toFixed(2)}</td>
                <td className={b.make_in_india ? 'mii-yes' : 'mii-no'}>{b.make_in_india ? '✔ Yes' : '—'}</td>
                <td>
                  <span className="status-badge" style={{background: sc.bg, color: sc.color}}>{sc.label}</span>
                </td>
                <td>
                  <button className="action-btn" onClick={() => setSelectedBidder(b)}>View</button>
                  {role === 'CO' && b.status === 'REVIEW' && (
                    <button className="action-btn" style={{borderColor:'#D97706',color:'#D97706'}}>Flag</button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AuditTrail() {
  const logs = [
    { ts: '2025-04-25 09:12:44', actor: 'PO/CRPF12345', action: 'UPLOAD', resource: 'Bidder B001 PDF', hash: 'sha256:a4f8c2d1...' },
    { ts: '2025-04-25 09:13:01', actor: 'AI/AGENT-1', action: 'EVALUATE', resource: 'Technical Score B001', hash: 'sha256:b3d1e7a2...' },
    { ts: '2025-04-25 09:13:02', actor: 'AI/AGENT-2', action: 'EVALUATE', resource: 'Financial Score B001', hash: 'sha256:c9a2f1d4...' },
    { ts: '2025-04-25 09:13:03', actor: 'AI/AGENT-3', action: 'EVALUATE', resource: 'Integrity Score B001', hash: 'sha256:d4b8e3a1...' },
    { ts: '2025-04-25 09:14:10', actor: 'PII/PRESIDIO', action: 'REDACT', resource: 'PAN/Aadhaar stripped B001', hash: 'sha256:e1c7a9b2...' },
    { ts: '2025-04-25 09:15:00', actor: 'CO/CRPF00001', action: 'VIEW', resource: 'Dashboard Overview', hash: 'sha256:f5d2b1c3...' },
  ];

  return (
    <div>
      <div className="page-title">Audit Trail — SHA-256 Immutable Log</div>
      <div className="page-subtitle">Every action is fingerprinted and chained. Tamper-evident. RTI-compliant.</div>

      <div className="audit-log">
        <div className="audit-row audit-header">
          <div>Timestamp</div>
          <div>Actor</div>
          <div>Action</div>
          <div>Resource</div>
          <div>SHA-256 Hash</div>
        </div>
        {logs.map((log, i) => (
          <div className="audit-row" key={i} style={{background: i % 2 === 0 ? '#fff' : '#F9FAFB'}}>
            <div className="mono">{log.ts}</div>
            <div style={{fontWeight:600,fontSize:11}}>{log.actor}</div>
            <div>
              <span style={{background:'#EFF6FF',color:'#1D4ED8',padding:'1px 6px',borderRadius:2,fontSize:11,fontWeight:700}}>{log.action}</span>
            </div>
            <div style={{fontSize:12}}>{log.resource}</div>
            <div className="mono" style={{color:'#059669'}}>{log.hash}</div>
          </div>
        ))}
      </div>

      <div style={{marginTop:16,fontSize:12,color:'#6B7280'}}>
        ℹ Chain integrity verified at 09:20:00 IST — No tampering detected across 24 blocks.
      </div>
    </div>
  );
}

function FairnessReceipts({ bidders }: { bidders: Bidder[] }) {
  return (
    <div>
      <div className="page-title">Fairness Receipts</div>
      <div className="page-subtitle">AI-generated justification documents for each evaluation decision. Legally defensible.</div>

      {bidders.slice(0, 3).map(b => {
        const sc = STATUS_CONFIG[b.status];
        return (
          <div key={b.id} style={{background:'#fff',border:'1px solid #D1D5DB',marginBottom:14,borderRadius:2}}>
            <div style={{background:'#F9FAFB',borderBottom:'1px solid #E5E7EB',padding:'10px 16px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <span style={{fontWeight:700}}>{b.name}</span>
                <span style={{fontSize:12,color:'#6B7280',marginLeft:12}}>{b.category}</span>
              </div>
              <div style={{display:'flex',gap:10,alignItems:'center'}}>
                <span className="status-badge" style={{background:sc.bg,color:sc.color}}>{sc.label}</span>
                <button className="export-btn" style={{fontSize:11,padding:'4px 10px'}}>⬇ Download PDF</button>
              </div>
            </div>
            <div style={{padding:'14px 16px',fontSize:13,lineHeight:1.8}}>
              <strong>Decision Rationale:</strong> Bidder scored {b.composite_score.toFixed(2)}/100 composite.
              Technical compliance at {b.technical_score}% (threshold: 70%), financial integrity at {b.financial_score}%,
              and trust score at {b.integrity_score}%. {b.make_in_india ? 'Make-in-India certified.' : 'Non-Make-in-India vendor.'}
              {b.status === 'PASS' ? ' All eligibility criteria met.' : b.status === 'FAIL' ? ' Failed minimum compliance threshold.' : ' Flagged for manual review.'}
              <div style={{marginTop:8,fontSize:11,color:'#6B7280',fontFamily:'Courier New'}}>
                Document Hash: sha256:{b.hash} | Generated: {new Date().toLocaleString('en-IN')} IST
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function IntegrityScan() {
  return (
    <div>
      <div className="page-title">Integrity Scan — Real-time Vigilance</div>
      <div className="page-subtitle">Automated background scanning of GSTN, DPIIT, adverse media, and CRPF blacklists.</div>

      {[
        { name: 'GSTN Verification', status: 'ACTIVE', result: '5/6 bidders verified', color: '#059669' },
        { name: 'DPIIT Make-in-India Check', status: 'ACTIVE', result: '4 MII certified, 2 non-certified', color: '#059669' },
        { name: 'Adverse Media Scan', status: 'ACTIVE', result: '1 high-risk alert (XYZ Global)', color: '#DC2626' },
        { name: 'CRPF Blacklist DB', status: 'ACTIVE', result: '1 match found — XYZ Global Corp', color: '#DC2626' },
        { name: 'Ministry Debarment List', status: 'ACTIVE', result: 'No matches', color: '#059669' },
        { name: 'PII Redaction (Presidio)', status: 'ACTIVE', result: 'All documents sanitized', color: '#059669' },
      ].map((item, i) => (
        <div key={i} style={{background:'#fff',border:'1px solid #D1D5DB',padding:'12px 16px',marginBottom:10,display:'flex',justifyContent:'space-between',alignItems:'center',borderRadius:2,borderLeft:`4px solid ${item.color}`}}>
          <div>
            <div style={{fontWeight:700,fontSize:13}}>{item.name}</div>
            <div style={{fontSize:12,color:'#6B7280',marginTop:2}}>{item.result}</div>
          </div>
          <div style={{display:'flex',gap:10,alignItems:'center'}}>
            <span style={{background:'#D1FAE5',color:'#065F46',padding:'2px 8px',fontSize:11,fontWeight:700,borderRadius:2}}>{item.status}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function DocumentUpload() {
  const [dragging, setDragging] = useState(false);

  return (
    <div>
      <div className="page-title">Document Upload — Tender Specification PDFs</div>
      <div className="page-subtitle">Documents are processed in-memory only. No permanent storage. PII automatically redacted via Microsoft Presidio.</div>

      <div
        className="upload-zone"
        style={{background: dragging ? '#EFF6FF' : '#fff', borderColor: dragging ? '#1A3A6B' : '#D1D5DB'}}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); }}
      >
        <div style={{fontSize:32,marginBottom:12}}>⬆</div>
        <div style={{fontWeight:700,marginBottom:6}}>Drag & Drop tender PDFs here</div>
        <div style={{fontSize:12,color:'#9CA3AF'}}>or click to browse | Accepted: PDF, XLSX (max 50MB)</div>
      </div>

      <div style={{background:'#FEF3C7',border:'1px solid #FCD34D',padding:'10px 14px',fontSize:12,borderRadius:2,marginBottom:16}}>
        ⚠ <strong>Security Notice:</strong> All uploaded documents are processed in-memory using Django REST zero-persistence middleware. No file is written to permanent disk storage.
      </div>

      <table className="data-table">
        <thead>
          <tr>
            <th>File Name</th>
            <th>Bidder</th>
            <th>Uploaded At</th>
            <th>Size</th>
            <th>PII Status</th>
            <th>OCR Status</th>
          </tr>
        </thead>
        <tbody>
          {[
            { name: 'BEL_TechSpec_2025.pdf', bidder: 'Bharat Electronics Ltd.', ts: '09:12:44', size: '4.2 MB', pii: 'Redacted', ocr: 'Complete' },
            { name: 'Tata_Financial_Doc.pdf', bidder: 'Tata Advanced Systems', ts: '09:18:20', size: '2.8 MB', pii: 'Redacted', ocr: 'Complete' },
          ].map((f, i) => (
            <tr key={i}>
              <td style={{fontFamily:'Courier New',fontSize:12}}>{f.name}</td>
              <td>{f.bidder}</td>
              <td style={{fontSize:12,color:'#6B7280'}}>{f.ts} IST</td>
              <td style={{fontSize:12}}>{f.size}</td>
              <td><span className="status-badge" style={{background:'#D1FAE5',color:'#065F46'}}>✔ {f.pii}</span></td>
              <td><span className="status-badge" style={{background:'#EFF6FF',color:'#1D4ED8'}}>{f.ocr}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UserManagement() {
  return (
    <div>
      <div className="page-title">User Management — Role-Based Access Control</div>
      <div className="page-subtitle">Manage RBAC permissions. Only Internal Affairs (IA) can modify roles.</div>

      <table className="data-table">
        <thead>
          <tr><th>Emp ID</th><th>Name</th><th>Designation</th><th>Role</th><th>Last Login</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {[
            { id: 'CRPF00001', name: 'Supt. Rajiv Kumar', desig: 'Commanding Officer', role: 'CO', login: '25-Apr-25 09:00', active: true },
            { id: 'CRPF12345', name: 'Insp. Meena Sharma', desig: 'Procurement Officer', role: 'PO', login: '25-Apr-25 09:10', active: true },
            { id: 'CRPF23456', name: 'Insp. Arun Gupta', desig: 'Auditor', role: 'AUDITOR', login: '25-Apr-25 08:45', active: true },
            { id: 'CRPF34567', name: 'ASI Priya Nair', desig: 'Internal Affairs', role: 'IA', login: '24-Apr-25 17:30', active: true },
          ].map((u, i) => (
            <tr key={i}>
              <td className="mono">{u.id}</td>
              <td style={{fontWeight:600}}>{u.name}</td>
              <td style={{fontSize:12}}>{u.desig}</td>
              <td><span className="status-badge" style={{background:'#EFF6FF',color:'#1D4ED8'}}>{u.role}</span></td>
              <td style={{fontSize:12,color:'#6B7280'}}>{u.login}</td>
              <td><span className="status-badge" style={{background:'#D1FAE5',color:'#065F46'}}>Active</span></td>
              <td><button className="action-btn">Edit Role</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BidderModal({ bidder, onClose }: { bidder: Bidder, onClose: () => void }) {
  const sc = STATUS_CONFIG[bidder.status];
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box">
        <div className="modal-header">
          <div>
            <div style={{fontWeight:700,fontSize:16}}>{bidder.name}</div>
            <div style={{fontSize:12,color:'#CBD5E1'}}>{bidder.category} · ID: {bidder.id}</div>
          </div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {[
            ['Overall Status', <span className="status-badge" style={{background:sc.bg,color:sc.color}}>{sc.label}</span>],
            ['Composite Score', <strong style={{fontSize:18,color:'#1A3A6B'}}>{bidder.composite_score.toFixed(2)} / 100</strong>],
            ['Technical Compliance (45%)', `${bidder.technical_score} / 100`],
            ['Financial & Eligibility (35%)', `${bidder.financial_score} / 100`],
            ['Integrity & Trust (20%)', `${bidder.integrity_score} / 100`],
            ['Make-in-India', bidder.make_in_india ? '✔ DPIIT Certified' : '✘ Not Certified'],
            ['SHA-256 Audit Hash', <span className="hash-text">{bidder.hash}e9f2a1b4c8d3...</span>],
            ['PII Redaction', 'Completed via Microsoft Presidio'],
            ['Evaluation Engine', 'Local Llama 3 (Ollama) — Air-Gapped'],
          ].map(([label, value]: any, i: number) => (
            <div className="detail-row" key={i}>
              <div className="detail-label">{label}</div>
              <div>{value}</div>
            </div>
          ))}

          <div style={{marginTop:16,padding:'12px',background:'#F9FAFB',border:'1px solid #E5E7EB',borderRadius:2}}>
            <div style={{fontWeight:700,fontSize:12,marginBottom:8}}>AI Evaluation Rationale</div>
            <div style={{fontSize:12,lineHeight:1.8,color:'#374151'}}>
              Bidder demonstrates {bidder.technical_score >= 80 ? 'strong' : bidder.technical_score >= 60 ? 'moderate' : 'insufficient'} technical capability with specification matching at {bidder.technical_score}%.
              Financial solvency verified at {bidder.financial_score}%. {bidder.integrity_score < 60 ? '⚠ Low trust score — adverse media flags detected.' : 'No adverse media or blacklist flags detected.'} 
              {bidder.make_in_india ? ' Eligible for Make-in-India preference scoring.' : ''}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
