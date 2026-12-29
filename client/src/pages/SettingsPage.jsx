import { useEffect, useState } from 'react';
import { User, KeyRound, Server, GraduationCap, Save } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import LoadingState from '../components/LoadingState';

export default function SettingsPage() {
  const { isEvaluator, updateUser } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [systemInfo, setSystemInfo] = useState(null);
  const [projectInfo, setProjectInfo] = useState(null);

  const [profile, setProfile] = useState({ name: '', email: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    api
      .get('/settings')
      .then((res) => {
        setProfile({
          name: res.data.profile.name,
          email: res.data.profile.email,
        });
        setSystemInfo(res.data.systemInfo);
        setProjectInfo(res.data.projectInfo);
      })
      .catch((err) => {
        showToast(getErrorMessage(err, 'Failed to load settings.'), 'error');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.put('/settings/profile', profile);
      updateUser(res.data.profile);
      showToast('Admin profile updated successfully.');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update profile.'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPasswordError('');

    if (passwords.newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await api.put('/settings/password', passwords);
      showToast('Password updated successfully.');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPasswordError(getErrorMessage(err, 'Failed to change password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) return <LoadingState message="Loading settings..." />;

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Admin Settings</h2>
          <p className="page-subtitle">Manage administrator profile, password security, and system details.</p>
        </div>
      </div>

      <div className="grid-2">
        {/* Admin Profile */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <User size={18} color="var(--blue-600)" /> Account Profile
            </h3>
            {isEvaluator && <span className="badge badge-info">Read-Only</span>}
          </div>
          <form onSubmit={handleProfileSave}>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                type="text"
                className="input"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                disabled={isEvaluator}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                className="input"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                disabled={isEvaluator}
                required
              />
            </div>
            {!isEvaluator && (
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                <Save size={16} /> {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            )}
          </form>
        </div>

        {/* Change Password */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <KeyRound size={18} color="var(--teal-600)" /> Change Password
            </h3>
          </div>
          {isEvaluator ? (
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Password changes and profile edits are disabled in Project Evaluator Demo Mode.
            </p>
          ) : (
            <>
              {passwordError && <div className="form-error">{passwordError}</div>}
              <form onSubmit={handlePasswordChange}>
                <div className="form-group">
                  <label className="form-label">Current Password</label>
                  <input
                    type="password"
                    className="input"
                    value={passwords.currentPassword}
                    onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">New Password</label>
                  <input
                    type="password"
                    className="input"
                    value={passwords.newPassword}
                    onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Confirm New Password</label>
                  <input
                    type="password"
                    className="input"
                    value={passwords.confirmPassword}
                    onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
                    required
                  />
                </div>
                <button type="submit" className="btn btn-primary" disabled={savingPassword}>
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      <div className="grid-2">
        {/* System Information */}
        {systemInfo && (
          <div className="card">
            <div className="card-header">
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Server size={18} color="var(--blue-600)" /> System Information
              </h3>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <tbody>
                  <tr>
                    <td>Application</td>
                    <td><strong>{systemInfo.appName} v{systemInfo.appVersion}</strong></td>
                  </tr>
                  <tr>
                    <td>Node.js Runtime</td>
                    <td><span className="code-pill">{systemInfo.nodeVersion}</span></td>
                  </tr>
                  <tr>
                    <td>SQLite Engine</td>
                    <td><span className="code-pill">SQLite {systemInfo.sqliteVersion}</span></td>
                  </tr>
                  <tr>
                    <td>Platform</td>
                    <td>{systemInfo.platform}</td>
                  </tr>
                  <tr>
                    <td>Server Uptime</td>
                    <td>{systemInfo.uptimeSeconds} seconds</td>
                  </tr>
                  <tr>
                    <td>Database Records</td>
                    <td style={{ fontSize: '0.82rem' }}>
                      {systemInfo.recordCounts.machines} machines • {systemInfo.recordCounts.products} products •{' '}
                      {systemInfo.recordCounts.inventory} stock slots • {systemInfo.recordCounts.transactions} transactions
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Project Information */}
        {projectInfo && (
          <div className="card">
            <div className="card-header">
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <GraduationCap size={18} color="var(--teal-600)" /> Project Information
              </h3>
            </div>
            <p style={{ fontWeight: 600, marginBottom: 6 }}>{projectInfo.title}</p>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginBottom: 12 }}>
              {projectInfo.type}
            </p>
            <p style={{ fontSize: '0.86rem', marginBottom: 14 }}>
              <strong>Technology Stack:</strong> {projectInfo.stack}
            </p>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>
                IMPLEMENTED MODULES
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {projectInfo.modules.map((mod) => (
                  <span key={mod} className="badge badge-info">{mod}</span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
