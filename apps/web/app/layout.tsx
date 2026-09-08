import type { Metadata } from 'next';
import './globals.css';
import Navigation from '@/components/Navigation';
import { AuthProvider } from '@/context/AuthContext';

export const metadata: Metadata = {
  title: 'Taskloom — AI Agent Task Runner',
  description: 'Describe a goal in plain English. An AI agent breaks it into steps, executes them with real tools, and shows you a live trace of its reasoning.',
  keywords: 'AI agent, task runner, autonomous AI, AI tools, agent platform',
  openGraph: {
    title: 'Taskloom — AI Agent Task Runner',
    description: 'Autonomous AI agent that plans, acts, and observes — live.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body>
        <AuthProvider>
          <div className="min-h-screen flex flex-col">
            <Navigation />
            <main className="flex-1">
              {children}
            </main>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
