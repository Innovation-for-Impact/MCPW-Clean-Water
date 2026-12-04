import { NavLink } from 'react-router-dom';

export default function Sidebar() {
  return (
    <nav className="sidebar">
      <div className="sidebar-section">
        <div className="sidebar-label">Response</div>
        <NavLink to="/" end>Report Spill</NavLink>
        <NavLink to="/incidents">View Incidents</NavLink>
      </div>
      <div className="sidebar-divider" />
      <div className="sidebar-section">
        <div className="sidebar-label">Directory</div>
        <NavLink to="/contacts">Contacts</NavLink>
        <NavLink to="/rules">Rules</NavLink>
      </div>
      <div className="sidebar-divider" />
      <div className="sidebar-section">
        <div className="sidebar-label">System</div>
        <NavLink to="/admin">Admin</NavLink>
      </div>
    </nav>
  );
}
