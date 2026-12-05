import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { SocketProvider } from '@/context/SocketContext';
import AppShell from '@/components/AppShell';

export const metadata = {
  title: 'VitalCare — Smart Health Care & Medicine Delivery',
  description: 'Daily health routines, personalized nutrition & SMS agent, and real-time medicine delivery powered by Next.js.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="bg-neutral-50 text-neutral-900 antialiased selection:bg-black selection:text-white">
        <AuthProvider>
          <CartProvider>
            <SocketProvider>
              <AppShell>{children}</AppShell>
            </SocketProvider>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
