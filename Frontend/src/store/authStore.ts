import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { UserProfile } from '../types/auth.types';

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (token: string, userData: UserProfile) => void;
  logout: () => void;
  updateUserProfile: (newData: Partial<UserProfile>) => void;
  setUser: (userData: UserProfile) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,

      login: (token, userData) => {
        localStorage.setItem('tata_saka_token', token);
        localStorage.setItem('tata_saka_user', JSON.stringify(userData));
        set({
          token,
          user: userData,
          isAuthenticated: true,
          isLoading: false,
        });
      },

      logout: () => {
        localStorage.removeItem('tata_saka_token');
        localStorage.removeItem('tata_saka_user');
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          isLoading: false,
        });
      },

      setUser: (userData) => {
        localStorage.setItem('tata_saka_user', JSON.stringify(userData));
        set({ user: userData, isAuthenticated: true });
      },

      updateUserProfile: (newData) => {
        set((state) => {
          if (!state.user) return state;
          const updatedUser = { ...state.user, ...newData };
          localStorage.setItem('tata_saka_user', JSON.stringify(updatedUser));
          return { user: updatedUser };
        });
      },
    }),
    {
      name: 'tata-saka-auth-storage',
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);
