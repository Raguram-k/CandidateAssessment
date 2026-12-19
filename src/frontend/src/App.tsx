import { Navigate, Route, Routes } from 'react-router-dom';
import CandidateApp from './candidate/CandidateApp';
import StaffApp from './staff/StaffApp';

// One app, two portals. Candidate and staff sessions are separate (see design doc, API outline).
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/candidate" replace />} />
      <Route path="/candidate/*" element={<CandidateApp />} />
      <Route path="/staff/*" element={<StaffApp />} />
      <Route path="*" element={<Navigate to="/candidate" replace />} />
    </Routes>
  );
}
