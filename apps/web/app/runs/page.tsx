import Dashboard from '@/components/Dashboard';

export const metadata = {
  title: 'Dashboard — Taskloom',
  description: 'View all your agent runs, costs, and step traces.',
};

export default function RunsPage() {
  return (
    <div style={{ paddingTop: '40px' }}>
      <Dashboard />
    </div>
  );
}
