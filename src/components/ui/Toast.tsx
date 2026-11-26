import toast, { Toaster } from 'react-hot-toast';

/**
 * Global Toast provider styled to match the minimal black/white H&M aesthetic.
 */
export function StoreToaster() {
  return (
    <Toaster
      position="bottom-right"
      toastOptions={{
        duration: 2800,
        style: {
          borderRadius: '0px',
          background: '#000000',
          color: '#ffffff',
          fontSize: '13px',
          padding: '12px 16px',
          letterSpacing: '0.02em',
        },
        success: {
          iconTheme: {
            primary: '#f5f0e8',
            secondary: '#000000',
          },
        },
        error: {
          style: {
            background: '#dc2626',
            color: '#ffffff',
          },
        },
      }}
    />
  );
}

export const showToast = {
  success: (message: string) => toast.success(message),
  error: (message: string) => toast.error(message),
  info: (message: string) => toast(message),
};
