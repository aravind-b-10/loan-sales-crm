"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, Loader2, LogIn, ShieldCheck, Users } from "lucide-react";
import { loginAction, type LoginState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [email, setEmail] = useState(state.email ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  return (
    <>
      <form action={action} className="mt-8 grid gap-4">
        {next && <input type="hidden" name="next" value={next} />}
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="h-11" />
        </Field>
        <Field label="Password" htmlFor="password">
          <div className="relative">
            <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pr-10" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        {state.error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
        <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
          {pending ? <Loader2 className="animate-spin" /> : <LogIn />}
          Sign in
        </Button>
      </form>

      <div className="mt-8 rounded-2xl border bg-card p-4">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Demo accounts</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setEmail("admin@demo.com"); setPassword("Admin@123"); }} className="flex items-center gap-2 rounded-xl border p-2.5 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5">
            <ShieldCheck className="size-4 text-primary" />
            <span><span className="block font-medium">Admin</span><span className="text-xs text-muted-foreground">admin@demo.com</span></span>
          </button>
          <button type="button" onClick={() => { setEmail("staff1@demo.com"); setPassword("Staff@123"); }} className="flex items-center gap-2 rounded-xl border p-2.5 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5">
            <Users className="size-4 text-primary" />
            <span><span className="block font-medium">Staff</span><span className="text-xs text-muted-foreground">staff1@demo.com</span></span>
          </button>
        </div>
      </div>
    </>
  );
}
