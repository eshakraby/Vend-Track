import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Cpu, Eye, EyeOff, Lock, Mail, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { getErrorMessage } from '../services/api';

const EVALUATOR_DEMO = {
  email: 'evaluator@vendtrack.com',
  password: 'Evaluator123!',
};

export default function LoginPage() {
  const { user, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
      showToast('Welcome back to Vend-Track!');
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Login failed. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEvaluatorLogin = async () => {
    setError('');
    setSubmitting(true);
    try {
      await login(EVALUATOR_DEMO.email, EVALUATOR_DEMO.password);
      showToast('Signed in with Project Evaluator (Read-Only) access.');
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Evaluator demo login failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-logo" style={{ width: 46, height: 46 }}>
            <Cpu size={24} />
          </div>
          <div>
            <h1 className="login-title">Vend-Track</h1>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Vending Machine Management System
            </p>
          </div>
        </div>

        <p className="login-subtitle">
          Sign in with your administrator account to manage machines, inventory, and transactions.
        </p>

        {error && <div className="form-error">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">
              Email Address
            </label>
            <div style={{ position: 'relative' }}>
              <Mail
                size={16}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                id="login-email"
                type="email"
                className="input"
                style={{ paddingLeft: 38 }}
                placeholder="admin@vendtrack.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock
                size={16}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="input"
                style={{ paddingLeft: 38, paddingRight: 40 }}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                }}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 10, padding: '11px 16px' }}
            disabled={submitting}
          >
            <LogIn size={17} />
            {submitting ? 'Signing in...' : 'Sign In to Dashboard'}
          </button>
        </form>

        {/* Project Evaluator Demo Access */}
        <div
          style={{
            marginTop: 20,
            padding: '14px 16px',
            borderRadius: 10,
            backgroundColor: 'var(--blue-50)',
            border: '1px solid #bfdbfe',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <ShieldCheck size={17} color="var(--blue-600)" />
            <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>
              Project Evaluator Demo Access
            </strong>
            <span className="badge badge-info" style={{ marginLeft: 'auto' }}>Read-Only</span>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
            For university evaluation: explore the live dashboard, machines, products, inventory, transactions, monitoring, and reports without modify permissions.
          </p>
          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #dbeafe',
              borderRadius: 8,
              padding: '8px 10px',
              fontSize: '0.79rem',
              marginBottom: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
            }}
          >
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Demo Email: </span>
              <code style={{ fontWeight: 600 }}>{EVALUATOR_DEMO.email}</code>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Demo Password: </span>
              <code style={{ fontWeight: 600 }}>{EVALUATOR_DEMO.password}</code>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', borderColor: '#93c5fd', color: 'var(--blue-700)', fontWeight: 600 }}
            onClick={handleEvaluatorLogin}
            disabled={submitting}
          >
            <ShieldCheck size={16} />
            {submitting ? 'Signing in...' : 'Login as Evaluator'}
          </button>
        </div>

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid var(--border-color)',
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            textAlign: 'center',
          }}
        >
          University CSE Final-Year Project • Admin Portal
        </div>
      </div>
    </div>
  );
}
