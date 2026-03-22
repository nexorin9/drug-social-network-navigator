import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import DrugSearch from './pages/DrugSearch';
import PatientRisk from './pages/PatientRisk';
import DrugSocialReport from './pages/DrugSocialReport';
import './App.css';

function App() {
  const location = useLocation();

  return (
    <BrowserRouter>
      <div className="app">
        <nav className="nav">
          <div className="nav-brand">
            <span className="nav-logo">💊</span>
            <span className="nav-title">Drug Social Network</span>
          </div>
          <div className="nav-links">
            <Link
              to="/"
              className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}
            >
              药物搜索
            </Link>
            <Link
              to="/patient-risk"
              className={`nav-link ${location.pathname === '/patient-risk' ? 'active' : ''}`}
            >
              患者风险
            </Link>
            <Link
              to="/drug-social-report"
              className={`nav-link ${location.pathname === '/drug-social-report' ? 'active' : ''}`}
            >
              社交报告
            </Link>
          </div>
        </nav>

        <main className="main-content">
          <Routes>
            <Route path="/" element={<DrugSearch />} />
            <Route path="/patient-risk" element={<PatientRisk />} />
            <Route path="/drug-social-report" element={<DrugSocialReport />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
