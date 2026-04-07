import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

type SafeUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  isAdmin: boolean;
  emailVerified: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  walletAddress: string | null;
  role: string;
  builderId: number | null;
  needsOnboarding?: boolean;
  builder: {
    id: number;
    displayName: string;
    name: string;
    bio: string;
    imageUrl: string;
    score: number;
    rankPosition: number;
    humanCheckmark: boolean;
    twitterHandle: string;
    githubHandle: string;
    builderCode: string;
    tags: string[];
    mainRole: string;
    walletVerified: boolean;
  } | null;
};

async function fetchUser(): Promise<SafeUser | null> {
  const response = await fetch("/api/auth/user", {
    credentials: "include",
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`${response.status}: ${response.statusText}`);
  }

  return response.json();
}

async function login(data: { email: string; password: string }): Promise<SafeUser> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.message || "Login failed");
  }

  return response.json();
}

async function register(data: { email: string; password: string; firstName?: string; lastName?: string }): Promise<SafeUser> {
  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.message || "Registration failed");
  }

  return response.json();
}

async function logout(): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  });
}

async function walletLoginFn(): Promise<{ nonce: string; message: string }> {
  const response = await fetch("/api/auth/nonce", {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Failed to get nonce");
  }

  const { nonce } = await response.json();
  return { nonce, message: `Sign in to BuilderScout\n\nNonce: ${nonce}` };
}

async function verifyWalletFn(data: { walletAddress: string; signature: string }): Promise<SafeUser> {
  const response = await fetch("/api/auth/wallet", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.message || "Wallet verification failed");
  }

  return response.json();
}

export function useAuth() {
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useQuery<SafeUser | null>({
    queryKey: ["/api/auth/user"],
    queryFn: fetchUser,
    retry: false,
    staleTime: 1000 * 60 * 5,
  });

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: (user) => {
      queryClient.setQueryData(["/api/auth/user"], user);
    },
  });

  const registerMutation = useMutation({
    mutationFn: register,
    onSuccess: (user) => {
      queryClient.setQueryData(["/api/auth/user"], user);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.setQueryData(["/api/auth/user"], null);
    },
  });

  const walletLoginMutation = useMutation({
    mutationFn: walletLoginFn,
  });

  const verifyWalletMutation = useMutation({
    mutationFn: verifyWalletFn,
    onSuccess: (user) => {
      queryClient.setQueryData(["/api/auth/user"], user);
    },
  });

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    login: loginMutation.mutateAsync,
    loginError: loginMutation.error?.message,
    isLoggingIn: loginMutation.isPending,
    register: registerMutation.mutateAsync,
    registerError: registerMutation.error?.message,
    isRegistering: registerMutation.isPending,
    logout: logoutMutation.mutate,
    isLoggingOut: logoutMutation.isPending,
    walletLogin: walletLoginMutation.mutateAsync,
    verifyWallet: verifyWalletMutation.mutateAsync,
    isVerifyingWallet: verifyWalletMutation.isPending,
  };
}
