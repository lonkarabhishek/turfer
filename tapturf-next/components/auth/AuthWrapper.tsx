"use client";

import { Suspense, type ReactNode } from "react";
import { AuthProvider } from "./AuthProvider";
import { LoginModal } from "./LoginModal";
import { WelcomeToast } from "./WelcomeToast";
import { MobileNav } from "@/components/layout/MobileNav";
import { UsernamePrompt } from "@/components/account/UsernamePrompt";
import { EmailPrompt } from "@/components/account/EmailPrompt";
import { PhonePrompt } from "@/components/account/PhonePrompt";
import { ClosingGate } from "@/components/account/ClosingGate";
import { PolicyNotice } from "@/components/legal/PolicyNotice";
import { ViewerSignal } from "@/components/profile/ViewerSignal";
import { WhatsNew } from "@/components/whatsnew/WhatsNew";

/**
 * The outer <Suspense> used to wrap the WHOLE app tree so LoginModal's
 * useSearchParams() wouldn't bail out. That worked, but it also meant
 * page content was inside a Suspense boundary — Next.js treats such a
 * subtree as opting into CSR when children hit any client-only hook.
 * Push the boundary down to just LoginModal (the only useSearchParams
 * caller here) so children render directly and stay server-rendered.
 */
export function AuthWrapper({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      {children}
      <MobileNav />
      <Suspense fallback={null}>
        <LoginModal />
      </Suspense>
      <WelcomeToast />
      <UsernamePrompt />
      <EmailPrompt />
      <PhonePrompt />
      <PolicyNotice />
      <WhatsNew />
      <ViewerSignal />
      <ClosingGate />
    </AuthProvider>
  );
}
