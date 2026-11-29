import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nordhavn Agent Sandbox',
  description: 'A live sandbox of AI agents for testing prompt injection and agent security.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
