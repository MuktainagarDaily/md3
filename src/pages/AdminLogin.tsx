import { Navigate } from 'react-router-dom';

// Legacy route — unified into /auth. Kept so old bookmarks still work.
export default function AdminLogin() {
  return <Navigate to="/auth" replace />;
}
