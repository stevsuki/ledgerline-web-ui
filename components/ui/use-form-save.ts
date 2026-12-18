import { useState, useTransition, type FormEvent } from "react";

import { IDLE_AUTH_STATE, type AuthFormState } from "@/lib/auth/form-state";

type SaveAction = (
  previousState: AuthFormState,
  formData: FormData,
) => Promise<AuthFormState>;

/**
 * A form over a Server Action that keeps what was typed when the save is
 * refused. React resets a form once its `action` settles, which puts every
 * uncontrolled field — and every select — back to where it opened; submitting by
 * hand leaves them alone.
 */
export function useFormSave(
  action: SaveAction,
  onSaved: (notice: string) => void,
): {
  readonly state: AuthFormState;
  readonly isSaving: boolean;
  readonly submit: (event: FormEvent<HTMLFormElement>) => void;
  /** Drops the last failure, when the form turns into a different one. */
  readonly clear: () => void;
} {
  const [state, setState] = useState<AuthFormState>(IDLE_AUTH_STATE);
  const [isSaving, startSaving] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startSaving(async () => {
      const next = await action(IDLE_AUTH_STATE, formData);
      setState(next);
      if (next.notice) {
        onSaved(next.notice);
      }
    });
  }

  return {
    state,
    isSaving,
    submit,
    clear: () => setState(IDLE_AUTH_STATE),
  };
}
