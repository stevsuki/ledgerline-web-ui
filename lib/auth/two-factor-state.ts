/** What the two-factor panel's action hands back. Kept out of the "use server" file. */

export const TWO_FACTOR_INTENT = {
  setup: "setup",
  enable: "enable",
  disable: "disable",
  regenerate: "regenerate",
  forgetDevices: "forget-devices",
  dismiss: "dismiss",
} as const;

export type TwoFactorPanelState = {
  /** idle: the resting panel · scan: QR on screen · codes: recovery codes on screen. */
  readonly stage: "idle" | "scan" | "codes";
  readonly error: string;
  readonly notice: string;
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly setup: { readonly secret: string; readonly qrDataUrl: string } | null;
  /** Shown once, straight after they are issued. */
  readonly recoveryCodes: readonly string[];
};

export const IDLE_TWO_FACTOR_STATE: TwoFactorPanelState = {
  stage: "idle",
  error: "",
  notice: "",
  fieldErrors: {},
  setup: null,
  recoveryCodes: [],
};
