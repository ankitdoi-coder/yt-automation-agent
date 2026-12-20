import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Alert } from 'react-native';
import { secureStorage } from '@/services/storage';

export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string;
  plan: 'free' | 'pro' | 'premium' | 'enterprise';
  credits: number;
  totalCreditsEarned: number;
  totalCreditsUsed: number;
  subscriptionExpiry?: string;
  isAdmin?: boolean;
  createdAt: number;
  lastLoginAt: number;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number; // in INR
  currency: 'INR';
  credits: number;
  validityDays: number;
  features: string[];
  isPopular?: boolean;
  description: string;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free Plan',
    price: 0,
    currency: 'INR',
    credits: 10,
    validityDays: 30,
    features: [
      '10 free credits per month',
      'Basic quiz templates',
      'Standard video quality',
      'Community support'
    ],
    description: 'Perfect for trying out ExamIQ Studio'
  },
  {
    id: 'pro',
    name: 'Pro Plan',
    price: 299,
    currency: 'INR',
    credits: 100,
    validityDays: 30,
    features: [
      '100 credits per month',
      'All quiz templates',
      'HD video quality',
      'Priority support',
      'Remove watermark',
      'Custom branding'
    ],
    isPopular: true,
    description: 'Best for regular content creators'
  },
  {
    id: 'premium',
    name: 'Premium Plan',
    price: 799,
    currency: 'INR',
    credits: 500,
    validityDays: 30,
    features: [
      '500 credits per month',
      'All templates + premium',
      '4K video quality',
      'Priority support',
      'Remove watermark',
      'Custom branding',
      'API access',
      'Analytics dashboard'
    ],
    description: 'For professional content teams'
  },
  {
    id: 'enterprise',
    name: 'Enterprise Plan',
    price: 2499,
    currency: 'INR',
    credits: 2000,
    validityDays: 30,
    features: [
      '2000 credits per month',
      'Unlimited everything',
      'Dedicated account manager',
      'Custom integrations',
      'SLA guarantee',
      'White-label solution',
      'Team collaboration'
    ],
    description: 'For large organizations'
  }
];

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, password: string, name: string, phone?: string) => Promise<boolean>;
  logout: () => Promise<void>;
  updateCredits: (credits: number) => Promise<void>;
  useCredits: (amount: number) => Promise<boolean>;
  refreshUser: () => Promise<void>;
  upgradePlan: (planId: string) => Promise<void>;
  addCredits: (amount: number) => Promise<void>;
  setUserPlan: (plan: User['plan'], credits: number) => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const ADMIN_EMAIL = 'ankitdoi82@gmail.com';
const ADMIN_PHONE = '8239512145';

const DEFAULT_FREE_CREDITS = 10;
const AD_REWARD_CREDITS = 2;

const MOCK_USERS_KEY = 'mock_users';
const CURRENT_USER_KEY = 'current_user';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadUserSession();
  }, []);

  const loadUserSession = async () => {
    try {
      const savedUser = await secureStorage.getCredential({ envName: CURRENT_USER_KEY } as any);
      if (savedUser) {
        const user = JSON.parse(savedUser);
        setUser(user);
      }
    } catch (error) {
      console.error('Failed to load user session:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveUserSession = async (userData: User) => {
    await secureStorage.setCredential({ envName: CURRENT_USER_KEY } as any, JSON.stringify(userData));
    setUser(userData);
  };

  const getMockUsers = async (): Promise<Record<string, any>> => {
    try {
      const data = await secureStorage.getCredential({ envName: MOCK_USERS_KEY } as any);
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  };

  const saveMockUsers = async (users: Record<string, any>) => {
    await secureStorage.setCredential({ envName: MOCK_USERS_KEY } as any, JSON.stringify(users));
  };

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const users = await getMockUsers();
      const user = users[email];
      
      if (!user) {
        Alert.alert('Error', 'No account found with this email');
        return false;
      }
      
      if (user.password !== password) {
        Alert.alert('Error', 'Incorrect password');
        return false;
      }
      
      const userData: User = {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        plan: user.plan || 'free',
        credits: user.credits || 0,
        totalCreditsEarned: user.totalCreditsEarned || 0,
        totalCreditsUsed: user.totalCreditsUsed || 0,
        subscriptionExpiry: user.subscriptionExpiry,
        isAdmin: user.email === ADMIN_EMAIL,
        createdAt: user.createdAt,
        lastLoginAt: Date.now()
      };
      
      await saveUserSession(userData);
      return true;
    } catch (error) {
      Alert.alert('Error', 'Login failed. Please try again.');
      return false;
    }
  };

  const register = async (email: string, password: string, name: string, phone?: string): Promise<boolean> => {
    try {
      const users = await getMockUsers();
      
      if (users[email]) {
        Alert.alert('Error', 'Account already exists with this email');
        return false;
      }
      
      const userId = `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const newUser = {
        id: userId,
        email,
        password,
        name,
        phone,
        plan: 'free',
        credits: DEFAULT_FREE_CREDITS,
        totalCreditsEarned: DEFAULT_FREE_CREDITS,
        totalCreditsUsed: 0,
        subscriptionExpiry: null,
        isAdmin: email === ADMIN_EMAIL,
        createdAt: Date.now(),
        lastLoginAt: Date.now()
      };
      
      users[email] = newUser;
      await saveMockUsers(users);
      
      const userData: User = {
        id: userId,
        email,
        name,
        phone,
        plan: 'free',
        credits: DEFAULT_FREE_CREDITS,
        totalCreditsEarned: DEFAULT_FREE_CREDITS,
        totalCreditsUsed: 0,
        isAdmin: email === ADMIN_EMAIL,
        createdAt: Date.now(),
        lastLoginAt: Date.now()
      };
      
      const { password: _pw, ...userDataToSave } = newUser;
      await saveUserSession({ ...userDataToSave, subscriptionExpiry: undefined } as User);
      return true;
    } catch (error) {
      Alert.alert('Error', 'Registration failed. Please try again.');
      return false;
    }
  };

  const logout = async () => {
    await secureStorage.deleteCredential(CURRENT_USER_KEY);
    setUser(null);
  };

  const updateCredits = async (credits: number): Promise<void> => {
    if (!user) return;
    const updatedUser = { ...user, credits: Math.max(0, user.credits + credits) };
    await saveUserSession(updatedUser);
  };

  const useCredits = async (amount: number): Promise<boolean> => {
    if (!user || user.credits < amount) {
      Alert.alert('Insufficient Credits', `You need ${amount} credits but have ${user?.credits || 0}. Watch ads or upgrade your plan.`);
      return false;
    }
    
    const updatedUser = { 
      ...user, 
      credits: user.credits - amount,
      totalCreditsUsed: user.totalCreditsUsed + amount
    };
    await saveUserSession(updatedUser);
    return true;
  };

  const addCredits = async (amount: number): Promise<void> => {
    if (!user) return;
    const updatedUser = { 
      ...user, 
      credits: user.credits + amount,
      totalCreditsEarned: user.totalCreditsEarned + amount
    };
    await saveUserSession(updatedUser);
  };

  const watchAdForCredits = async (): Promise<boolean> => {
    if (!user) return false;
    
    // In real app, this would show an actual ad
    // For now, simulate ad watching with a delay
    Alert.alert('Watch Ad', 'Watch a short video ad to earn credits', [
      { text: 'Cancel', style: 'cancel' },
      { 
        text: 'Watch Ad', 
        onPress: async () => {
          // Simulate ad watching
          Alert.alert('Thanks!', 'Ad watched successfully!');
          await addCredits(AD_REWARD_CREDITS);
        }
      }
      ]);
    return true;
  };

  const refreshUser = async () => {
    await loadUserSession();
  };

  const upgradePlan = async (planId: string): Promise<void> => {
    const plan = SUBSCRIPTION_PLANS.find(p => p.id === planId);
    if (!plan) return;
    
    // For now, just show contact admin message
    Alert.alert(
      'Upgrade Plan',
      `To upgrade to ${plan.name} (₹${plan.price}/month), please contact admin:\n\nEmail: ${ADMIN_EMAIL}\nWhatsApp: ${ADMIN_PHONE}\n\nPayment via UPI. After payment, admin will activate your plan.`,
      [
        { text: 'Contact via WhatsApp', onPress: () => {
          // Open WhatsApp
        }},
        { text: 'Contact via Email', onPress: () => {
          // Open email
        }},
        { text: 'OK' }
      ]
    );
  };

  const setUserPlan = async (plan: User['plan'], credits: number): Promise<void> => {
    if (!user) return;
    const updatedUser = { ...user, plan, credits };
    await saveUserSession(updatedUser);
  };

  const isAdmin = (): boolean => {
    return user?.email === ADMIN_EMAIL || user?.isAdmin === true;
  };

  const contactAdmin = () => {
    Alert.alert(
      'Contact Admin',
      `Need help with subscription or have questions?\n\nEmail: ${ADMIN_EMAIL}\nWhatsApp: ${ADMIN_PHONE}`,
      [
        { text: 'WhatsApp', onPress: () => { /* Open WhatsApp */ } },
        { text: 'Email', onPress: () => { /* Open Email */ } },
        { text: 'Call', onPress: () => { /* Call */ } },
        { text: 'Cancel', style: 'cancel' }
      ]
    );
  };

  const value = {
    user,
    isLoading,
    isAuthenticated: !!user,
    login,
    register,
    logout,
    updateCredits,
    useCredits,
    refreshUser,
    upgradePlan,
    addCredits,
    setUserPlan,
    isAdmin: isAdmin(),
    contactAdmin,
    watchAdForCredits,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}