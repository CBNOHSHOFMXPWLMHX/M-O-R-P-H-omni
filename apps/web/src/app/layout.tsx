import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'M-O-R-P-H-omni — Reactive Network 10-Byte Cross-Chain Router',
  description:
    'Autonomous omnichain stealth payments triggered by 10-byte MIP-001 frames via Reactive Smart Contracts.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, backgroundColor: '#07090e' }}>{children}</body>
    </html>
  );
}
