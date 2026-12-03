import { NavLink } from 'react-router-dom';

export default function Sidebar() {
  return (
    <nav className="sidebar">
      <div className="sidebar-section">
        <div className="sidebar-label">Response</div>
        <NavLink to="/" end>
          <span className="sidebar-icon">&#9888;</span> Report Spill
        </NavLink>
        <NavLink to="/incidents">
          <span className="sidebar-icon">&#9776;</span> View Incidents
        </NavLink>
      </div>
      <div className="sidebar-divider" />
      <div className="sidebar-section">
        <div className="sidebar-label">Directory</div>
        <NavLink to="/contacts">
          <span className="sidebar-icon">&#9742;</span> Contacts
        </NavLink>
        <NavLink to="/rules">
          <span className="sidebar-icon">&#9881;</span> Rules
        </NavLink>
      </div>
      <div className="sidebar-divider" />
      <div className="sidebar-section">
        <div className="sidebar-label">System</div>
        <NavLink to="/admin">
          <span className="sidebar-icon">&#9879;</span> Admin
        </NavLink>
      </div>
    </nav>
  );
}
