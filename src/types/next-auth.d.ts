import type { DefaultSession } from "next-auth";
import type { GlobalRoleName } from "@/config/enums";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: GlobalRoleName;
    } & DefaultSession["user"];
  }

  interface User {
    role?: GlobalRoleName;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: GlobalRoleName;
  }
}
