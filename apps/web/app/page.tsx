'use client';

import { useAuth } from '@/context/AuthContext';
import GoalInput from '@/components/GoalInput';
import LandingPage from '@/components/LandingPage';

export default function HomePage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div className="spinner" style={{ width: '32px', height: '32px' }} />
      </div>
    );
  }

  if (!user) {
    return <LandingPage />;
  }

  return (
    <div style={{ paddingTop: '40px' }}>
      <GoalInput />
    </div>
  );
}
