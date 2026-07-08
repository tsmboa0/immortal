"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type {
  AccountType,
  ICSPRClickSDK,
  SendResult,
} from "@make-software/csprclick-core-types";

interface ClickContextState {
  publicKey: string | undefined;
  provider: string | undefined;
  clickRef: ICSPRClickSDK | undefined;
  isLoaded: boolean;
  signIn: () => void;
  signOut: () => void;
  sendTransaction: (
    transaction: string | object,
    signingPublicKey: string,
  ) => Promise<SendResult | undefined>;
}

const ClickContext = createContext<ClickContextState | undefined>(undefined);

function initClickOptions() {
  if (typeof window === "undefined") return;

  window.clickUIOptions = {
    uiContainer: "csprclick-ui",
    rootAppElement: "body",
    show1ClickModal: false,
    showTopBar: false,
    accountMenuItems: [],
    defaultTheme: "dark",
  };

  window.clickSDKOptions = {
    appName: "Immortal",
    appId: process.env.NEXT_PUBLIC_CSPRCLICK_APP_ID ?? "csprclick-template",
    providers: ["casper-wallet", "ledger", "metamask-snap"],
    contentMode: "iframe",
  };
}

export function ClickProvider({ children }: { children: ReactNode }) {
  const [connectedAccount, setConnectedAccount] = useState<
    AccountType | undefined
  >(undefined);
  const [clickRef, setClickRef] = useState<ICSPRClickSDK | undefined>(
    undefined,
  );
  const [isLoaded, setIsLoaded] = useState(false);

  const checkActiveAccount = useCallback(async (ref: ICSPRClickSDK) => {
    try {
      const account = await ref.getActiveAccountAsync({ withBalance: true });
      setConnectedAccount(account?.public_key ? account : undefined);
    } catch {
      setConnectedAccount(undefined);
    }
  }, []);

  useEffect(() => {
    initClickOptions();

    const onSignedIn = () => checkActiveAccount(window.csprclick!);
    const onSwitched = () => checkActiveAccount(window.csprclick!);
    const onSignedOut = () => setConnectedAccount(undefined);
    const onAccountChanged = (event: { detail?: AccountType }) => {
      const account = event.detail;
      setConnectedAccount(account?.public_key ? account : undefined);
    };

    const onLoaded = () => {
      if (!window.csprclick) return;
      setClickRef(window.csprclick);
      setIsLoaded(true);
      window.csprclick.on("csprclick:signed_in", onSignedIn);
      window.csprclick.on("csprclick:switched_account", onSwitched);
      window.csprclick.on("csprclick:signed_out", onSignedOut);
      window.csprclick.on("csprclick:account_changed", onAccountChanged);
      checkActiveAccount(window.csprclick);
    };

    window.addEventListener("csprclick:loaded", onLoaded);

    if (!document.querySelector("script#csprclick-client")) {
      const script = document.createElement("script");
      script.src =
        "https://cdn.cspr.click/ui/v2.1.0/csprclick-client-2.1.0.js";
      script.async = true;
      script.id = "csprclick-client";
      document.head.appendChild(script);
    }

    return () => {
      window.removeEventListener("csprclick:loaded", onLoaded);
      window.csprclick?.off("csprclick:signed_in", onSignedIn);
      window.csprclick?.off("csprclick:switched_account", onSwitched);
      window.csprclick?.off("csprclick:signed_out", onSignedOut);
      window.csprclick?.off("csprclick:account_changed", onAccountChanged);
    };
  }, [checkActiveAccount]);

  const signIn = useCallback(() => {
    clickRef?.signIn();
  }, [clickRef]);

  const signOut = useCallback(() => {
    clickRef?.signOut();
  }, [clickRef]);

  const sendTransaction = useCallback(
    async (transaction: string | object, signingPublicKey: string) => {
      if (!clickRef) {
        throw new Error("CSPR.click is not loaded yet.");
      }
      const normalizedKey = signingPublicKey.toLowerCase();
      return clickRef.send(transaction, normalizedKey, true);
    },
    [clickRef],
  );

  return (
    <ClickContext.Provider
      value={{
        publicKey: connectedAccount?.public_key,
        provider: connectedAccount?.provider,
        clickRef,
        isLoaded,
        signIn,
        signOut,
        sendTransaction,
      }}
    >
      <div id="csprclick-ui" className="csprclick-host" />
      {children}
    </ClickContext.Provider>
  );
}

export function useClickRef(): ClickContextState {
  const context = useContext(ClickContext);
  if (!context) {
    throw new Error("useClickRef must be used within ClickProvider");
  }
  return context;
}
