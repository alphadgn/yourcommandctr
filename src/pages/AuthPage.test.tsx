import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AuthPage from './AuthPage';

const mocks = vi.hoisted(() => ({ signIn: vi.fn(), signUp: vi.fn(), reset: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ signIn: mocks.signIn, signUp: mocks.signUp }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { resetPasswordForEmail: mocks.reset } } }));
vi.mock('@/lib/router-compat', () => ({ useNavigate: () => vi.fn(), Link: ({ to, children, ...rest }: { to: string; children?: React.ReactNode }) => <a href={to} {...rest}>{children}</a> }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(cleanup);
beforeEach(() => vi.resetAllMocks());
const open = () => render(<AuthPage />);
const submit = () => {
  fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'test@example.com' } });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'incorrect' } });
  fireEvent.submit(screen.getByPlaceholderText('you@example.com').closest('form')!);
};
describe('password recovery follows a failed sign-in', () => {
  it('starts hidden and remains hidden after successful sign-in', async () => {
    mocks.signIn.mockResolvedValue(undefined);
    open();
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).not.toBeInTheDocument();
    submit();
    await waitFor(() => expect(mocks.signIn).toHaveBeenCalledWith('test@example.com', 'incorrect'));
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).not.toBeInTheDocument();
  });
  it('appears after failure and clears when switching tabs', async () => {
    mocks.signIn.mockRejectedValue(new Error('Invalid login credentials'));
    open(); submit();
    expect(await screen.findByRole('button', { name: 'Forgot password?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Sign Up mode' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Sign Up mode' }));
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).not.toBeInTheDocument();
  });
  it('does not offer password recovery for a failed signup', async () => {
    mocks.signUp.mockRejectedValue(new Error('Signup failed'));
    open(); fireEvent.click(screen.getByRole('switch', { name: 'Sign Up mode' })); submit();
    await waitFor(() => expect(mocks.signUp).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Forgot password?' })).not.toBeInTheDocument();
  });
});