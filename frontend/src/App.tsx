import { Component, type ReactNode } from 'react';
import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom';
import { useAuthContext } from '@/context/AuthContext';
import LoginForm from '@/components/LoginForm';
import Header from '@/components/layout/Header';
import Sidebar from '@/components/layout/Sidebar';
import Footer from '@/components/layout/Footer';
import ReportSpillPage from '@/components/pages/ReportSpillPage';
import SpillResultsPage from '@/components/pages/SpillResultsPage';
import ContactsPage from '@/components/pages/ContactsPage';
import IncidentsPage from '@/components/pages/IncidentsPage';
import RulesPage from '@/components/pages/RulesPage';
import AdminPage from '@/components/pages/AdminPage';
import './App.css';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, color: '#B33A2A' }}>
          <h2>Something went wrong</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{this.state.error.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { authState } = useAuthContext();

  if (!authState.isAuthenticated) {
    return <LoginForm />;
  }

  return (
    <div className="app">
      <Header />
      <div className="layout">
        <Sidebar />
        <Routes>
          <Route path="/" element={<ReportSpillPage />} />
          <Route path="/results" element={<SpillResultsPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route path="/incidents" element={<IncidentsPage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </div>
      <Footer />
    </div>
  );
}

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
const Router = DEMO_MODE ? HashRouter : BrowserRouter;
const routerProps = DEMO_MODE ? {} : { basename: import.meta.env.BASE_URL };

export default function App() {
  return (
    <ErrorBoundary>
      <Router {...routerProps}>
        <AppContent />
      </Router>
    </ErrorBoundary>
  );
}
