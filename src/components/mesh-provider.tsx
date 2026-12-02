"use client";

import { MeshProvider } from "@meshsdk/react";
import React from "react";

interface MeshClientProviderProps {
  children: React.ReactNode;
}

export default function MeshClientProvider({ children }: MeshClientProviderProps) {
  return <MeshProvider>{children}</MeshProvider>;
}
