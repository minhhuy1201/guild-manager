import { create } from "zustand";

interface BondViewState {
  /** "Ẩn Nhất Tuyến Khiên": every Bond mark off. Not persisted, so a reload shows them again */
  isHidden: boolean;
  /** "Ẩn dây nối": only the hover and drag lines off. Not persisted either */
  areLinesHidden: boolean;
  /** Member whose card the mouse rests on */
  hoveredId: string | null;
  toggleHidden: () => void;
  toggleLinesHidden: () => void;
  setHoveredId: (id: string | null) => void;
}

/** How the Bond marks are looked at. A store, so the choice outlives a change of day or match. */
export const useBondViewStore = create<BondViewState>((set) => ({
  isHidden: false,
  areLinesHidden: false,
  hoveredId: null,
  toggleHidden: () => set((state) => ({ isHidden: !state.isHidden })),
  toggleLinesHidden: () =>
    set((state) => ({ areLinesHidden: !state.areLinesHidden })),
  setHoveredId: (hoveredId) => set({ hoveredId }),
}));
