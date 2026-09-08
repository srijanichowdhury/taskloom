import { Metadata } from 'next';
import RunTrace from '@/components/RunTrace';

interface RunPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: RunPageProps): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Run ${id.slice(0, 8)} — Taskloom`,
    description: 'Live agent run trace with step-by-step reasoning.',
  };
}

export default async function RunPage({ params }: RunPageProps) {
  const { id } = await params;
  return (
    <div style={{ paddingTop: '40px' }}>
      <RunTrace runId={id} />
    </div>
  );
}
