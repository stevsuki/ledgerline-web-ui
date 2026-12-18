"use client";

import { useState } from "react";

export type ColumnHover = {
  /** The last column read; kept after leaving, so the tooltip fades in place. */
  readonly index: number;
  readonly isOpen: boolean;
  readonly show: (index: number) => void;
  readonly hide: () => void;
};

/** Which column of a chart is being read, by pointer, touch or keyboard alike. */
export function useColumnHover(): ColumnHover {
  const [state, setState] = useState({ index: 0, isOpen: false });

  return {
    ...state,
    show: (index) => setState({ index, isOpen: true }),
    hide: () => setState((previous) => ({ ...previous, isOpen: false })),
  };
}
