import { Navigate } from 'react-router-dom';

/**
 * Root redirect. Routing is defined in main.tsx.
 */
export default function App() {
  return <Navigate to="/" replace />;
}

