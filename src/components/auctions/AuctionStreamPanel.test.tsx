import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuctionStreamPanel } from './AuctionStreamPanel';

const join = vi.fn(async () => true);
vi.mock('@/hooks/useLiveMedia', () => ({
  useLiveMedia: () => ({ status: 'idle', error: null, localStream: null, remoteStream: null, viewerCount: 0, isStreaming: false, join, leave: vi.fn() }),
}));
vi.mock('@/hooks/useExternalMedia', () => ({ useExternalMedia: () => null }));

const props = { auctionId: 'a', auctionTitle: 'Camry', creatorId: 'owner', currentUserId: 'owner', auctionStatus: 'live', streamMode: 'webrtc', streamUrl: null } as const;

describe('Join Auction is watch-only', () => {
  it('shows the owner no camera or Go Live control', () => {
    render(<AuctionStreamPanel {...props} />);
    expect(screen.queryByRole('button', { name: /go live/i })).not.toBeInTheDocument();
    expect(screen.getByText('Waiting for the auctioneer')).toBeInTheDocument();
  });
  it('offers Go Live to the owner only on the hosting page', () => {
    render(<AuctionStreamPanel {...props} hosting />);
    expect(screen.getByRole('button', { name: /go live/i })).toBeInTheDocument();
  });
  it('does not offer Go Live to a non-owner on the hosting page', () => {
    render(<AuctionStreamPanel {...props} currentUserId="someone-else" hosting />);
    expect(screen.queryByRole('button', { name: /go live/i })).not.toBeInTheDocument();
  });
});
