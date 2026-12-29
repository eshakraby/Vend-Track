import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Cpu,
  Package,
  Boxes,
  Receipt,
  Activity,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Store,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/machines', label: 'Vending Machines', icon: Store },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/transactions', label: 'Transactions', icon: Receipt },
  { to: '/monitoring', label: 'Monitoring', icon: Activity },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, isEvaluator, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const currentNav = NAV_ITEMS.find((item) => location.pathname.startsWith(item.to));
  const pageTitle = currentNav ? currentNav.label : 'Dashboard';

  const handleLogout = async () => {
    await logout();
    showToast('Logged out successfully.');
    navigate('/login');
  };

  const initials = (user?.name || 'Admin')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="brand-logo">
            <Cpu size={22} />
          </div>
          <div style={{ flex: 1 }}>
            <div className="brand-title">Vend-Track</div>
            <div className="brand-subtitle">Vending Management</div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="nav-link nav-logout" onClick={handleLogout}>
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="main-wrapper">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <h1 className="page-heading">{pageTitle}</h1>
          </div>

          <div className="topbar-right">
            {isEvaluator && (
              <span className="badge badge-info">Read-Only Evaluator Mode</span>
            )}
            <div className="admin-chip">
              <div className="admin-avatar">{initials}</div>
              <div className="admin-meta">
                <span className="admin-name">{user?.name || 'Administrator'}</span>
                <span className="admin-role">
                  {isEvaluator ? 'Evaluator (Read-Only)' : user?.email || 'admin'}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="content-area">
          {isEvaluator && (
            <div
              className="no-print"
              style={{
                marginBottom: 18,
                padding: '10px 14px',
                borderRadius: 10,
                backgroundColor: 'var(--blue-50)',
                border: '1px solid #bfdbfe',
                color: '#1e40af',
                fontSize: '0.84rem',
              }}
            >
              <strong>Project Evaluator Demo Mode:</strong> You can inspect all dashboards, machines, products, inventory, transactions, monitoring, and reports. Creating, editing, or deleting records is restricted to administrators.
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
